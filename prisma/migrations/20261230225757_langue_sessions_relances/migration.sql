-- AlterTable
ALTER TABLE "User" ADD COLUMN     "reactivationSentAt" TIMESTAMP(3),
ADD COLUMN     "sessionsValidFrom" TIMESTAMP(3),
ALTER COLUMN "locale" SET DEFAULT 'fr';

-- CreateIndex
CREATE INDEX "CreditTransaction_photoId_idx" ON "CreditTransaction"("photoId");


-- Never written until now: every account held the old default, whatever its language.
UPDATE "User" SET "locale" = 'fr';
