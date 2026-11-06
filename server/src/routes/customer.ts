import { Router } from "express";
import { prisma } from "../lib/prisma";
const router = Router()
type customer = { 
  thaiId          : string | undefined, 
  driverLicenseNo : string | undefined, 
  name            : string,
  phone           : string,
  lineUserId      : string | undefined, // เผื่อผูกบัญชี LINE ลูกค้าในอนาคต
}
router.post("/customer",async (req,res) =>{
    const customerInfo : customer = req.body
    const customer = await prisma.customer.create({
        data : customerInfo
    })
    if(!customer) res.status(400)
    else res.status(201).json(customer)
})
router.put("/customer/:id",async (req,res) =>{
    const customerInfo : customer = req.body
    const id : number= parseInt(req.params.id)
    const customer = await prisma.customer.update({
        where : {
            id : id
        },
        data : customerInfo
    })
    if(!customer) res.status(400)
    else res.status(200).json(customer)
})
export default router

