import { prisma } from "../lib/prisma";
import { EmcsDocType,EmcsJobType } from "@prisma/client";
type NewPhoto = {
    storageUrl : string
    lineMessageId : string
    lineWebhookEventId : string
    createdAt : Date
    lineSenderId? : string
    lineGroupId? : string
}
type Match = {
    claimId : number,
    photoId : number
}
export const DOC_TYPES_FOR_JOB: Record<EmcsJobType, EmcsDocType[]> = {
  CREATE_RECEIPT: [],
  CREATE_CLAIM:   ["PRE_REPAIR_CONDITION", "SUPPORTING_DOC", "CLAIM_FORM", "DRIVER_LICENSE"],
  UPLOAD_PHOTOS:  ["PROGRESS", "COMPLETED"],
}
// always saved as UNMATCHED (schema default); routing to a claim is a separate step
export async function createPhoto(input : NewPhoto) {
    return prisma.photo.create({
        data : {
            ...input,
            stage : "CONTACT", //need fixing later
        }
    })
}
export async function matchPhoto(input : Match){
    await prisma.photo.update({
        where : {
            id : input.photoId
        },
        data : {
            matchStatus : "MATCHED",
            claimId : input.claimId
        }
    })
}
export async function getUnmatchedPhoto(){
    const photo = await prisma.photo.findMany({
        where : {
            matchStatus : "UNMATCHED"
        },orderBy: [
      { lineGroupId: "asc" },
      { lineSenderId: "asc" },                           // ② second sort key
      { createdAt: "asc" },                           // ③ third sort key
    ],
    select: { id: true, createdAt: true, lineGroupId: true, lineSenderId: true }
    })

    return photo
}
// Called right after EMCS confirms each photo, so a retried job can't upload it twice
export async function markPhotoUploaded(photoId : number) {
    await prisma.photo.update({
        where : { id : photoId },
        data : { emcsStatus : "UPLOADED", emcsUploadedAt : new Date(), emcsError : null }
    })
}
export async function getPendingPhotosForJob(claimId: number, jobType: EmcsJobType) {
  const docTypes = DOC_TYPES_FOR_JOB[jobType]
  if (docTypes.length === 0) return []   // CREATE_RECEIPT: nothing to gather

  return prisma.photo.findMany({
    where: {
      claimId,
      matchStatus: "MATCHED",            // ① only photos already matched to the claim
      emcsDocType: { in: docTypes }, // ② "is one of these"
      NOT: { emcsStatus: "UPLOADED" },     // ③ skip what's already done
    },
  })
}
