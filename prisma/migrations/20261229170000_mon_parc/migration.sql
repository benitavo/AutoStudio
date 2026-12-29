-- AlterEnum
ALTER TYPE "VehicleStatus" ADD VALUE 'RESERVED' BEFORE 'SOLD';

-- AlterTable
ALTER TABLE "Workspace" ADD COLUMN     "publicAddress" TEXT,
ADD COLUMN     "publicPhone" TEXT;

-- AlterTable
ALTER TABLE "Vehicle" ADD COLUMN     "adText" TEXT,
ADD COLUMN     "engine" TEXT,
ADD COLUMN     "flaws" TEXT,
ADD COLUMN     "highlights" TEXT,
ADD COLUMN     "postText" TEXT,
ADD COLUMN     "previousPrice" DECIMAL(12,2),
ADD COLUMN     "publishedAt" TIMESTAMP(3),
ADD COLUMN     "slug" TEXT,
ADD COLUMN     "trustPoints" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- CreateTable
CREATE TABLE "VehicleLead" (
    "id" TEXT NOT NULL,
    "vehicleId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "phone" TEXT,
    "email" TEXT,
    "message" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "VehicleLead_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Vehicle_slug_key" ON "Vehicle"("slug");

-- CreateIndex
CREATE INDEX "VehicleLead_vehicleId_createdAt_idx" ON "VehicleLead"("vehicleId", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "VehicleLead_createdAt_idx" ON "VehicleLead"("createdAt");

-- AddForeignKey
ALTER TABLE "VehicleLead" ADD CONSTRAINT "VehicleLead_vehicleId_fkey" FOREIGN KEY ("vehicleId") REFERENCES "Vehicle"("id") ON DELETE CASCADE ON UPDATE CASCADE;
