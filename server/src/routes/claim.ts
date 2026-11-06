import { Router } from "express";
import { prisma } from "../lib/prisma";
import { ClaimStage, Prisma } from "@prisma/client";

const router = Router()
type Claim = {
    vehicleId : string,
    customerId : number,
    insurerId : number,
    claimDocNo : string
}
router.get("/claim/:id",async (req,res) =>{
    const id : number = parseInt(req.params.id)
    const claims = await prisma.claim.findUnique({
        where : {
            id : id
        },
        include : {
            customer : true,
            insurer : true,
            vehicle : true,
            equipment : true
        },
    })
    if(!claims) res.status(404).json({ message : "claim not found" })
    else res.status(200).json(claims)
})
// One handler for every GET /claim — Express treats "/claim/" and "/claim" as the same path,
// so two handlers meant the first one (stage) always won and ?plate= never ran.
//   ?plate=กข1234  → claims for that plate
//   ?stage=PRICED  → claims in that stage
//   (nothing)      → open claims (not DONE / CANCELLED)
router.get("/claim",async (req,res)=>{
    const { plate, stage } = req.query
    let where : Prisma.ClaimWhereInput

    if (typeof plate === "string") {
        where = { vehicle : { licensePlate : plate } }
    } else if (stage !== undefined) {
        // Object.values(ClaimStage) = every valid stage, so no switch to keep in sync with the enum
        const isStage = typeof stage === "string" && (Object.values(ClaimStage) as string[]).includes(stage)
        if (!isStage) {
            res.status(400).json({ message : "invalid stage" })
            return
        }
        where = { stage : stage as ClaimStage }
    } else {
        where = { stage : { notIn : [ClaimStage.DONE, ClaimStage.CANCELLED] } }
    }

    const claims = await prisma.claim.findMany({
        where,
        include : {
            insurer : true,
            vehicle : true,
        }
    })
    res.status(200).json(claims)
})

router.post("/claim",async (req,res) => {
    const claimInfo : Claim = req.body
    const claim = await prisma.claim.create({
        data : claimInfo,
    })
    if(!claim)res.status(400)
    else res.status(200).json(claim)
})
router.put("/claim/:id",async (req,res) => {
    const claimInfo : Claim = req.body
    const id = parseInt(req.params.id)
    const claim = await prisma.claim.update({
        where : {
            id : id
        },
        data : claimInfo,
    })
    if(!claim)res.status(400)
    else res.status(200).json(claim)
})
export default router

