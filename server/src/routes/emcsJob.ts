import { Router } from "express";
import { enqueueEmcsJob, retryJob } from "../service/emcsJob.service";
import { EmcsJobType } from "@prisma/client";
const router = Router()
router.post("/emcsJob",async(req,res)=> {
    // req.body is untrusted: reject bad input with 400 here, before it reaches Prisma as a 500
    const claimId = Number(req.body?.claimId)               // accepts 5 and "5"; anything else becomes NaN
    const jobType : unknown = req.body?.jobType
    if (!Number.isInteger(claimId) || claimId <= 0) {
        res.status(400).json({ message : "claimId must be a positive integer" })
        return
    }
    if (!(Object.values(EmcsJobType) as unknown[]).includes(jobType)) {
        res.status(400).json({ message : `jobType must be one of ${Object.values(EmcsJobType).join(", ")}` })
        return
    }
    // includes() can't narrow the type, so tell TS what we just checked
    const validJobType = jobType as EmcsJobType
    try {
        const emcsJob = await enqueueEmcsJob(claimId,validJobType)
        res.status(202).send()
    }catch(err){
        console.log("enqueue failed", err)
        res.status(500).send({message : "queue server failed"})
    }
})

// Manual retry: a person re-triggers a job that ended PARTIAL or FAILED (needsRetry = true)
router.post("/emcsJob/:id/retry", async (req, res) => {
    try {
        const result = await retryJob(req.params.id)
        if (result === "NOT_FOUND") {
            res.status(404).json({ message : "job not found" })
            return
        }
        if (result === "NOT_RETRYABLE") {
            // 409 Conflict: the request is fine, the job's current state isn't (QUEUED, RUNNING or DONE)
            res.status(409).json({ message : "only PARTIAL or FAILED jobs can be retried" })
            return
        }
        res.status(202).send()
    } catch (err) {
        console.log("retry failed", err)
        res.status(500).json({ message : "retry failed" })
    }
})
export default  router