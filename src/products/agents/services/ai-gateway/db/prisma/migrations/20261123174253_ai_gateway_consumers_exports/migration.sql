-- CreateEnum
CREATE TYPE "GatewayExportStatus" AS ENUM ('queued', 'running', 'completed', 'failed', 'cancelled');

-- DropForeignKey
ALTER TABLE "ConsumerLimits" DROP CONSTRAINT "ConsumerLimits_instanceOid_fkey";

-- AlterTable
ALTER TABLE "GatewayToken" DROP COLUMN "consumerRef",
ADD COLUMN     "consumerOid" BIGINT;

-- AlterTable
ALTER TABLE "SpendAlert" DROP COLUMN "consumerRef",
ADD COLUMN     "consumerOid" BIGINT;

-- DropTable
DROP TABLE "ConsumerLimits";

-- CreateTable
CREATE TABLE "Consumer" (
    "oid" BIGINT NOT NULL,
    "id" TEXT NOT NULL,
    "ref" TEXT NOT NULL,
    "parentRef" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "limits" JSONB NOT NULL DEFAULT '[]',
    "deletedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "instanceOid" BIGINT NOT NULL,

    CONSTRAINT "Consumer_pkey" PRIMARY KEY ("oid")
);

-- CreateTable
CREATE TABLE "GatewayExport" (
    "oid" BIGINT NOT NULL,
    "id" TEXT NOT NULL,
    "status" "GatewayExportStatus" NOT NULL DEFAULT 'queued',
    "kind" TEXT NOT NULL,
    "format" TEXT NOT NULL,
    "rangeFrom" TIMESTAMP(3) NOT NULL,
    "rangeTo" TIMESTAMP(3) NOT NULL,
    "filter" JSONB NOT NULL DEFAULT '{}',
    "groupBy" TEXT,
    "interval" TEXT,
    "includeContent" BOOLEAN NOT NULL DEFAULT false,
    "objectKey" TEXT NOT NULL,
    "uploadId" TEXT,
    "parts" JSONB NOT NULL DEFAULT '[]',
    "cursor" TEXT,
    "carry" BYTEA,
    "carryKey" TEXT,
    "readComplete" BOOLEAN NOT NULL DEFAULT false,
    "rows" BIGINT NOT NULL DEFAULT 0,
    "bytes" BIGINT NOT NULL DEFAULT 0,
    "truncated" BOOLEAN NOT NULL DEFAULT false,
    "leaseOwner" TEXT,
    "leaseExpiresAt" TIMESTAMP(3),
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "error" TEXT,
    "fileRef" TEXT NOT NULL,
    "createdBy" JSONB NOT NULL,
    "completedAt" TIMESTAMP(3),
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "instanceOid" BIGINT NOT NULL,

    CONSTRAINT "GatewayExport_pkey" PRIMARY KEY ("oid")
);

-- CreateIndex
CREATE UNIQUE INDEX "Consumer_id_key" ON "Consumer"("id");

-- CreateIndex
CREATE INDEX "Consumer_parentRef_idx" ON "Consumer"("parentRef");

-- CreateIndex
CREATE INDEX "Consumer_deletedAt_oid_idx" ON "Consumer"("deletedAt", "oid");

-- CreateIndex
CREATE UNIQUE INDEX "Consumer_instanceOid_ref_key" ON "Consumer"("instanceOid", "ref");

-- CreateIndex
CREATE UNIQUE INDEX "GatewayExport_id_key" ON "GatewayExport"("id");

-- CreateIndex
CREATE INDEX "GatewayExport_instanceOid_createdAt_idx" ON "GatewayExport"("instanceOid", "createdAt");

-- CreateIndex
CREATE INDEX "GatewayExport_status_leaseExpiresAt_idx" ON "GatewayExport"("status", "leaseExpiresAt");

-- CreateIndex
CREATE INDEX "GatewayExport_expiresAt_id_idx" ON "GatewayExport"("expiresAt", "id");

-- CreateIndex
CREATE INDEX "GatewayToken_consumerOid_idx" ON "GatewayToken"("consumerOid");

-- CreateIndex
CREATE INDEX "SpendAlert_consumerOid_idx" ON "SpendAlert"("consumerOid");

-- AddForeignKey
ALTER TABLE "GatewayToken" ADD CONSTRAINT "GatewayToken_consumerOid_fkey" FOREIGN KEY ("consumerOid") REFERENCES "Consumer"("oid") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Consumer" ADD CONSTRAINT "Consumer_instanceOid_fkey" FOREIGN KEY ("instanceOid") REFERENCES "Instance"("oid") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SpendAlert" ADD CONSTRAINT "SpendAlert_consumerOid_fkey" FOREIGN KEY ("consumerOid") REFERENCES "Consumer"("oid") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GatewayExport" ADD CONSTRAINT "GatewayExport_instanceOid_fkey" FOREIGN KEY ("instanceOid") REFERENCES "Instance"("oid") ON DELETE RESTRICT ON UPDATE CASCADE;
