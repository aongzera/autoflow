import { Router } from "express";
import { prisma } from "../lib/prisma";
import { FuelLevel } from "@prisma/client";
const router = Router()
type VehicleEquipmentInput = {
    claimId   : number,
    mileageKm : number,
    fuelLevel : FuelLevel,
    spareTire : boolean,
    hubCap    : boolean,
    jack      : boolean, // แม่แรง
    floorMats : boolean
}
router.post("/vehicleEquipment",async (req,res)=>{
    const { claimId, mileageKm, fuelLevel, spareTire, hubCap, jack, floorMats } : VehicleEquipmentInput = req.body
    const result = await prisma.vehicleEquipment.create({
        data : { claimId, mileageKm, fuelLevel, spareTire, hubCap, jack, floorMats }
    })
    res.status(201).json(result)
})

// claimId is @unique (one receipt per claim), so it identifies the row on its own
router.put("/vehicleEquipment/:claimId",async (req,res)=>{
    const { mileageKm, fuelLevel, spareTire, hubCap, jack, floorMats } : VehicleEquipmentInput = req.body
    const result = await prisma.vehicleEquipment.update({
        where : { claimId : parseInt(req.params.claimId) },
        data  : { mileageKm, fuelLevel, spareTire, hubCap, jack, floorMats }
    })
    res.status(200).json(result)
})
export default router
