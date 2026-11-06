import { Router } from "express";
import { prisma } from "../lib/prisma";
import { ClaimStage } from "@prisma/client";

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
router.get("/claim/",async (req,res)=>{
    const stage = req.query.stage
    // Object.values(ClaimStage) = every valid stage, so no switch to keep in sync with the enum
    const isStage = typeof stage === "string" && (Object.values(ClaimStage) as string[]).includes(stage)
    const enumStage = isStage ? (stage as ClaimStage) : null

   if(!enumStage){
        res.status(400).json({ message : "invalid stage" })
   }else{
        const claims = await prisma.claim.findMany({
        where : {
            stage : enumStage
        },
        include : {
            insurer : true,
            vehicle : true,
        }
    })
        res.status(200).send(claims)
   }
})
router.get("/claim",async (req,res)=>{
    const plate : string = String(req.query.plate)
    const claims = await prisma.claim.findMany({
        where : {
            vehicle : {
                licensePlate : plate
            }
        },
        include : {
            vehicle : true,
            insurer : true
        }
    })
    if(!claims) res.status(400)
    else res.status(200).json(claims)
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

