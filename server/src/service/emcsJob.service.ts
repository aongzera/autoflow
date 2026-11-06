import { prisma } from "../lib/prisma";
import { EmcsJob, EmcsJobType } from "@prisma/client";
import { getPendingPhotosForJob,DOC_TYPES_FOR_JOB  } from "./photo.service";
import { EmcsJobStatus } from "@prisma/client";
import { Prisma } from "@prisma/client";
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
const ALLOWED: Record<EmcsJobStatus, EmcsJobStatus[]> = {
  QUEUED:  ["RUNNING"],
  RUNNING: ["DONE", "PARTIAL", "FAILED"],
  DONE:    [],
  PARTIAL: ["QUEUED"],   // human pressed Retry
  FAILED:  ["QUEUED"],   // human pressed Retry
}
async function moveJob(id : string, to : EmcsJobStatus, data : Prisma.EmcsJobUpdateManyMutationInput = {}) {
    const from = (Object.keys(ALLOWED) as EmcsJobStatus[]).filter((s) => ALLOWED[s].includes(to))   // ①
    const result = await prisma.emcsJob.updateMany({                                                  // ②
        where : { id, status : { in : from } },                                                 // ③
        data : { ...data, status : to }
    })
    if (result.count === 0) throw new JobTransitionError(`job ${id} can't move to ${to}`)                     // ④
}

// Thrown when a job doesn't exist or its status has no arrow to the target, so callers can tell it apart from a DB error
export class JobTransitionError extends Error {}


// photos planned vs photos that reached EMCS in this attempt
export type JobProgress = { total : number, uploaded : number }

export async function finishJob(id : string, status : "DONE" | "FAILED" | "PARTIAL", progress : JobProgress, error? : string) {
    await moveJob(id, status, {
        error,
        finishedAt : new Date(),
        photosTotal : progress.total,
        photosUploaded : progress.uploaded,
        needsRetry : status === "DONE" ? false : true  // TODO ④ true for PARTIAL and FAILED, false for DONE
    })
}

// Only one worker runs (see ecosystem.config.cjs), so at startup any RUNNING job was left behind by a crash or kill.
// Call this once before the loop, never inside it: mid-loop, RUNNING just means a job is being worked on.
export async function failStuckJobs() : Promise<number> {
    const result = await prisma.emcsJob.updateMany({  // TODO ① many rows in one call (same method as moveJob)
        where : { status : "RUNNING" },  // TODO ② which status means "a worker was on it"?
        data : {
            status : "FAILED",  // TODO ③ the ALLOWED arrow out of RUNNING for a broken attempt
            needsRetry : true,  // TODO ④ should a person see it on the retry list?
            error : "worker stopped while this job was running",
            finishedAt : new Date(),
        }
    })
    return result.count  // TODO ⑤ how many rows changed
}

// A person pressed Retry: send a PARTIAL/FAILED job back to the queue on the same row.
// The status check happens inside moveJob's UPDATE, so two clicks at once can't queue it twice.
// Photos already UPLOADED stay that way, so the next attempt only sends the ones still PENDING.
export async function retryJob(id : string) : Promise<"QUEUED" | "NOT_FOUND" | "NOT_RETRYABLE"> {
    try {
        await moveJob(id, "QUEUED", {
            needsRetry : false,
            error : null,  // clear the last attempt's result so a QUEUED row doesn't show a stale failure
            startedAt : null,
            finishedAt : null,
            photosTotal : null,
            photosUploaded : null,
        })
        return "QUEUED"
    } catch (err) {
        if (!(err instanceof JobTransitionError)) throw err
        // moveJob changed 0 rows: either the id is wrong, or the job is QUEUED/RUNNING/DONE
        const exists = await prisma.emcsJob.count({ where : { id } })
        return exists ? "NOT_RETRYABLE" : "NOT_FOUND"
    }
}