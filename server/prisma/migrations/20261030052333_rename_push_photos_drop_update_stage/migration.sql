/*
  Warnings:

  - The values [PUSH_PHOTOS,UPDATE_STAGE] on the enum `EmcsJobType` will be removed. If these variants are still used in the database, this will fail.

*/
-- AlterEnum
BEGIN;
CREATE TYPE "EmcsJobType_new" AS ENUM ('CREATE_RECEIPT', 'CREATE_CLAIM', 'UPLOAD_PHOTOS');
ALTER TABLE "EmcsJob" ALTER COLUMN "jobType" TYPE "EmcsJobType_new" USING ("jobType"::text::"EmcsJobType_new");
ALTER TYPE "EmcsJobType" RENAME TO "EmcsJobType_old";
ALTER TYPE "EmcsJobType_new" RENAME TO "EmcsJobType";
DROP TYPE "public"."EmcsJobType_old";
COMMIT;

-- AlterTable
ALTER TABLE "Claim" ALTER COLUMN "eClaimNo" SET DEFAULT NULL;
