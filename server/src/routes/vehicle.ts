import { Router} from "express"
import { prisma } from "../lib/prisma"
import { normalizePlate } from "../lib/plate"
const router = Router()
type vehicle = {
    VIN : string, 
  licensePlate : string, // ทะเบียน = กุญแจหลักตอน LINE router จับคู่รูปเข้าคัน
  province     : string, // ทะเบียนซ้ำกันข้ามจังหวัดได้ ต้องมีจังหวัดคู่กันเสมอ
  brand        : string | undefined,
  model        : string | undefined
}
router.post("/vehicle",async (req,res)=>{
    const {VIN, licensePlate,province,brand,model} : vehicle = req.body
    const vehicle = await prisma.vehicle.create({
        data : {
            VIN : VIN,
            licensePlate : normalizePlate(licensePlate),
            province : province,
            brand : brand,
            model : model
        }
    })
    res.status(201).json(vehicle)  // create never returns null: a failure throws and Express 5 answers 500
})
router.put("/vehicle",async (req,res)=>{
    const {VIN, licensePlate,province,brand,model} : vehicle = req.body
    const vehicle = await prisma.vehicle.update({
        where : {
            VIN : VIN
        },
        data : {
            licensePlate : licensePlate,
            province : province,
            brand : brand,
            model : model
        }
    })
    res.status(200).json(vehicle)
})
export default router

