// The EMCS worker — a separate always-on process, so a slow upload can never block the web server.
// Run with: npm run worker
import { mkdtemp, writeFile, rm } from "node:fs/promises"
import os from "node:os"
import path from "node:path"
import { EmcsJob } from "@prisma/client"
import { prisma } from "../lib/prisma"
import { claimNextJob, finishJob, failStuckJobs, type JobProgress } from "../service/emcsJob.service"
import { getPendingPhotosForJob, markPhotoUploaded } from "../service/photo.service"
import { downloadImage } from "../lib/storage"
import { openEmcs, openClaimGallery, uploadPhoto, closeEmcs, findMissingUploads, EmcsSession, EmcsSessionExpired } from "./emcs"

const POLL_INTERVAL_MS = 5000
const MAX_RELOGINS = 2  // staff share the account, so don't keep kicking them out

let running = true

function sleep(ms : number) {
    return new Promise((resolve) => setTimeout(resolve, ms))
}

// progress is passed in (not returned) so processJob still has the count when runJob throws halfway
async function runJob(job : EmcsJob, progress : JobProgress) {
    if (job.jobType === "CREATE_RECEIPT") throw new Error("CREATE_RECEIPT is not built yet")

    const claim = await prisma.claim.findUniqueOrThrow({ where: { id: job.claimId }, include: { vehicle: true } })
    const photos = await getPendingPhotosForJob(job.claimId, job.jobType)
    progress.total = photos.length  // TODO ① how many photos this attempt plans to send
    if (photos.length === 0) return  // nothing to do, so don't log in to EMCS

    const dir = await mkdtemp(path.join(os.tmpdir(), "emcs-"))
    try {
        const openGallery = (session : EmcsSession) => openClaimGallery(session, claim.vehicle.licensePlate, claim.claimDocNo)
        let session = await openEmcs()
        try {
            const before = await openGallery(session)
            console.log(`[worker] claim ${claim.id} has ${before.length} images on EMCS, uploading ${photos.length}`)
            let expected = before.length
            let relogins = 0
            for (const photo of photos) {
                const bytes = await downloadImage(photo.storageUrl)
                const filePath = path.join(dir, `${photo.id}.jpg`)
                await writeFile(filePath, bytes)
                const docType = photo.emcsDocType!  // the pending query only returns typed photos
                try {
                    await uploadPhoto(session, filePath, docType)
                } catch (err) {
                    if (!(err instanceof EmcsSessionExpired) || ++relogins > MAX_RELOGINS) throw err
                    console.log(`[worker] session expired at photo ${photo.id}, logging in again`)
                    await closeEmcs(session)
                    session = await openEmcs()
                    // The file may have landed before we were logged out, so count before sending it again
                    const current = (await openGallery(session)).length
                    if (current === expected) await uploadPhoto(session, filePath, docType)
                    else if (current !== expected + 1) throw new Error(`expected ${expected} images on EMCS, found ${current}`)
                }
                await markPhotoUploaded(photo.id)
                progress.uploaded++  // TODO ② one more photo made it (not the same as expected, which counts the whole gallery)
                expected++
                console.log(`[  worker] uploaded photo ${photo.id}`)
            }

            // A fresh walk, because reloading the gallery could post the last form again
            await closeEmcs(session)
            session = await openEmcs()
            const after = await openGallery(session)
            const missing = findMissingUploads(before, after, photos.map((photo) => photo.emcsDocType!))
            if (missing.length > 0) throw new Error(`images missing on EMCS after upload: ${missing.join("; ")}`)
            console.log(`[worker] claim ${claim.id} checked on EMCS, now ${after.length} images`)
        } finally {
            await closeEmcs(session)
        }
    } finally {
        await rm(dir, { recursive: true, force: true })
    }
}

// One bad job must never stop the loop: record what happened and move on.
async function processJob(job : EmcsJob) {
    console.log(`[worker] claimed job ${job.id} (${job.jobType}, claim ${job.claimId}, attempt ${job.attempts})`)
    const progress : JobProgress = { total : 0, uploaded : 0 }
    try {
        await runJob(job, progress)
        await finishJob(job.id, "DONE", progress)
        console.log(`[worker] job ${job.id} done`)
    } catch (err) {
        const status = progress.uploaded !== 0 ? "PARTIAL" : "FAILED"  // TODO ③ PARTIAL = some photos made it before the error
        console.error(`[worker] job ${job.id} ${status} (${progress.uploaded}/${progress.total} photos)`, err)
        await finishJob(job.id, status, progress, (err as Error).message)
    }
}

async function main() {
    console.log("[worker] started")
    const stuck = await failStuckJobs()  // once, before claiming anything
    if (stuck > 0) console.log(`[worker] marked ${stuck} stuck job(s) FAILED`)
    while (running) {
        try {
            const job = await claimNextJob()
            if (job) {
                await processJob(job)
                continue  // there may be more work, don't sleep
            }
        } catch (err) {
            console.error("[worker] poll failed, will try again", err)  // e.g. the database is briefly unreachable
        }
        await sleep(POLL_INTERVAL_MS)
    }
    await prisma.$disconnect()
    console.log("[worker] stopped")
}

// Finish the current job, then let the loop exit by itself.
function shutdown() {
    console.log("[worker] shutting down...")
    running = false
}
process.on("SIGINT", shutdown)
process.on("SIGTERM", shutdown)

main().catch(async (err) => {
    console.error("[worker] crashed", err)
    await prisma.$disconnect()
    process.exit(1)
})
