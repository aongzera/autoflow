import { prisma } from "../lib/prisma";
import { EmcsJob, EmcsJobType } from "@prisma/client";
import { getPendingPhotosForJob,DOC_TYPES_FOR_JOB  } from "./photo.service";
export async function enqueueEmcsJob(claimId : number, emcsJobType : EmcsJobType) {
    if(emcsJobType == "UPLOAD_PHOTOS" || emcsJobType == "CREATE_CLAIM"){
            const waiting = await getPendingPhotosForJob(claimId,emcsJobType)
            if(waiting.length === 0)  return waiting
    }
    const existngEmcsJob = await prisma.emcsJob.findFirst({
        where : {
            claimId,
            jobType : emcsJobType,
            status: { in: ["QUEUED", "RUNNING"] }
        }
    })
    if(existngEmcsJob) return existngEmcsJob
    const emcsJob = await prisma.emcsJob.create({
        data : {
            claimId : claimId,
            jobType : emcsJobType,
        }
    })
    return emcsJob
}

// Take the oldest QUEUED job and mark it RUNNING in one statement, so two workers can never get the same job.
// Prisma's findFirst + update would leave a gap between the read and the write, hence raw SQL.
// SKIP LOCKED: if another worker has that row locked, move on to the next job instead of waiting.
export async function claimNextJob() : Promise<EmcsJob | null> {
    const claimed = await prisma.$queryRaw<EmcsJob[]>`
        UPDATE "EmcsJob"
        SET status = 'RUNNING', "startedAt" = now(), attempts = attempts + 1
        WHERE id = (
            SELECT id FROM "EmcsJob"
            WHERE status = 'QUEUED'
            ORDER BY "createdAt"
            LIMIT 1
            FOR UPDATE SKIP LOCKED
        )
        RETURNING *`
    return claimed[0] ?? null
}