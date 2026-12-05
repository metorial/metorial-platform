-- AlterTable
ALTER TABLE "Instance" ADD COLUMN     "modelUsageDirtyAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "Model" ADD COLUMN     "defaultRank" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "InstanceModelUsage" (
    "requests" INTEGER NOT NULL,
    "lastUsedAt" TIMESTAMP(3) NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "instanceOid" BIGINT NOT NULL,
    "modelOid" BIGINT NOT NULL,

    CONSTRAINT "InstanceModelUsage_pkey" PRIMARY KEY ("instanceOid","modelOid")
);

-- CreateIndex
CREATE INDEX "InstanceModelUsage_modelOid_idx" ON "InstanceModelUsage"("modelOid");

-- CreateIndex
CREATE INDEX "Instance_modelUsageDirtyAt_idx" ON "Instance"("modelUsageDirtyAt");

-- AddForeignKey
ALTER TABLE "InstanceModelUsage" ADD CONSTRAINT "InstanceModelUsage_instanceOid_fkey" FOREIGN KEY ("instanceOid") REFERENCES "Instance"("oid") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InstanceModelUsage" ADD CONSTRAINT "InstanceModelUsage_modelOid_fkey" FOREIGN KEY ("modelOid") REFERENCES "Model"("oid") ON DELETE CASCADE ON UPDATE CASCADE;

-- Backfill: every instance is recomputed by the first hourly run.
UPDATE "Instance" SET "modelUsageDirtyAt" = NOW() WHERE "archivedAt" IS NULL;
