// The EMCS worker — a separate always-on process, so a slow upload can never block the web server.
// Run with: npm run worker
import { EmcsJob } from "@prisma/client"
import type { Browser } from "puppeteer"
import { prisma } from "../lib/prisma"
import { claimNextJob } from "../service/emcsJob.service"

const POLL_INTERVAL_MS = 5000

let running = true
let browser = null as Browser | null  // set when W5 launches Puppeteer

function sleep(ms : number) {
    return new Promise((resolve) => setTimeout(resolve, ms))
}

// W4–W6 go here. Until then a claimed job stays RUNNING.
async function runJob(job : EmcsJob) {
    console.log(`[worker] claimed job ${job.id} (${job.jobType}, claim ${job.claimId}, attempt ${job.attempts})`)
}

async function main() {
    console.log("[worker] started")
    while (running) {
        const job = await claimNextJob()
        if (job) {
            await runJob(job)
            continue  // there may be more work, don't sleep
        }
        await sleep(POLL_INTERVAL_MS)
    }
    await browser?.close()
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
    await browser?.close()
    await prisma.$disconnect()
    process.exit(1)
})
