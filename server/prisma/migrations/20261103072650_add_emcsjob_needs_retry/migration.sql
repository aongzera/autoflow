-- AlterTable
ALTER TABLE "Claim" ALTER COLUMN "eClaimNo" SET DEFAULT NULL;

-- AlterTable
ALTER TABLE "EmcsJob" ADD COLUMN     "needsRetry" BOOLEAN NOT NULL DEFAULT false;
