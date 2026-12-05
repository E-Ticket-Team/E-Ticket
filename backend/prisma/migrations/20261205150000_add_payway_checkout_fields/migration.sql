-- AlterEnum
ALTER TYPE "PaymentProvider" ADD VALUE IF NOT EXISTS 'PAYWAY';

-- AlterTable
ALTER TABLE "payments"
ADD COLUMN "tranId" TEXT,
ADD COLUMN "apv" TEXT,
ADD COLUMN "gatewayStatusCode" TEXT,
ADD COLUMN "gatewayStatusText" TEXT,
ADD COLUMN "reqTime" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "payments_tranId_key" ON "payments"("tranId");
