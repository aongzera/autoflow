/*
  Warnings:

  - You are about to drop the column `photoStage` on the `EmcsJob` table. All the data in the column will be lost.

*/
-- AlterTable
ALTER TABLE "Claim" ALTER COLUMN "eClaimNo" SET DEFAULT NULL;

-- AlterTable
ALTER TABLE "EmcsJob" DROP COLUMN "photoStage";
