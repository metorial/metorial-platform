-- CreateEnum
CREATE TYPE "DestinationProvider" AS ENUM ('datadog', 'splunk');

-- CreateEnum
CREATE TYPE "DestinationStatus" AS ENUM ('active', 'disabled');

-- CreateEnum
CREATE TYPE "SourceKind" AS ENUM ('audit_logs', 'agent_tracking', 'ai_gateway');

-- CreateEnum
CREATE TYPE "SourceStatus" AS ENUM ('active', 'inactive');

-- CreateEnum
CREATE TYPE "DeliveryRunStatus" AS ENUM ('succeeded', 'failed');

-- CreateEnum
CREATE TYPE "ExportEventType" AS ENUM ('destination_created', 'destination_updated', 'destination_enabled', 'destination_disabled', 'destination_resumed', 'destination_migrated', 'test_succeeded', 'test_failed', 'delivery_error', 'delivery_paused', 'delivery_recovered', 'gap');

-- CreateTable
CREATE TABLE "Destination" (
    "oid" BIGINT NOT NULL,
    "id" TEXT NOT NULL,
    "organizationOid" BIGINT NOT NULL,
    "provider" "DestinationProvider" NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "status" "DestinationStatus" NOT NULL DEFAULT 'active',
    "configRedacted" JSONB NOT NULL,
    "nebulaSecretId" TEXT NOT NULL,
    "legacyAuditLogStreamId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "Destination_pkey" PRIMARY KEY ("oid")
);

-- CreateTable
CREATE TABLE "Source" (
    "oid" BIGINT NOT NULL,
    "id" TEXT NOT NULL,
    "organizationOid" BIGINT NOT NULL,
    "kind" "SourceKind" NOT NULL,
    "status" "SourceStatus" NOT NULL DEFAULT 'inactive',
    "filter" JSONB NOT NULL,
    "headSeq" BIGINT NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Source_pkey" PRIMARY KEY ("oid")
);

-- CreateTable
CREATE TABLE "Target" (
    "oid" BIGINT NOT NULL,
    "id" TEXT NOT NULL,
    "organizationOid" BIGINT NOT NULL,
    "sourceOid" BIGINT NOT NULL,
    "destinationOid" BIGINT NOT NULL,
    "cursorSeq" BIGINT NOT NULL DEFAULT 0,
    "skipThroughSourceKey" TEXT,
    "isPausedDueToError" BOOLEAN NOT NULL DEFAULT false,
    "pausedAt" TIMESTAMP(3),
    "failingSince" TIMESTAMP(3),
    "consecutiveErrorCount" INTEGER NOT NULL DEFAULT 0,
    "lastErrorMessage" TEXT,
    "lastErrorCode" TEXT,
    "lastErrorAt" TIMESTAMP(3),
    "nextAttemptAt" TIMESTAMP(3),
    "deliveryLeaseUntil" TIMESTAMP(3),
    "lastDeliveredAt" TIMESTAMP(3),
    "deliveredRecordCount" BIGINT NOT NULL DEFAULT 0,
    "droppedRecordCount" BIGINT NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Target_pkey" PRIMARY KEY ("oid")
);

-- CreateTable
CREATE TABLE "Chunk" (
    "oid" BIGINT NOT NULL,
    "organizationOid" BIGINT NOT NULL,
    "sourceOid" BIGINT NOT NULL,
    "seq" BIGINT NOT NULL,
    "idempotencyKey" TEXT NOT NULL,
    "recordCount" INTEGER NOT NULL,
    "byteSize" INTEGER NOT NULL,
    "firstSourceKey" TEXT NOT NULL,
    "lastSourceKey" TEXT NOT NULL,
    "data" BYTEA NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Chunk_pkey" PRIMARY KEY ("oid")
);

-- CreateTable
CREATE TABLE "DeliveryRun" (
    "oid" BIGINT NOT NULL,
    "id" TEXT NOT NULL,
    "targetOid" BIGINT NOT NULL,
    "status" "DeliveryRunStatus" NOT NULL,
    "fromSeq" BIGINT NOT NULL,
    "toSeq" BIGINT NOT NULL,
    "recordCount" INTEGER NOT NULL,
    "droppedCount" INTEGER NOT NULL DEFAULT 0,
    "batchCount" INTEGER NOT NULL,
    "durationMs" INTEGER NOT NULL,
    "httpStatusCode" INTEGER,
    "errorMessage" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DeliveryRun_pkey" PRIMARY KEY ("oid")
);

-- CreateTable
CREATE TABLE "ExportEvent" (
    "oid" BIGINT NOT NULL,
    "id" TEXT NOT NULL,
    "organizationOid" BIGINT NOT NULL,
    "destinationOid" BIGINT,
    "targetOid" BIGINT,
    "type" "ExportEventType" NOT NULL,
    "message" TEXT,
    "details" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ExportEvent_pkey" PRIMARY KEY ("oid")
);

-- CreateTable
CREATE TABLE "Organization" (
    "oid" BIGINT NOT NULL,
    "id" TEXT NOT NULL,
    "ref" TEXT NOT NULL,
    "name" TEXT,
    "nebulaTenantId" TEXT,
    "archivedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Organization_pkey" PRIMARY KEY ("oid")
);

-- CreateTable
CREATE TABLE "Project" (
    "oid" BIGINT NOT NULL,
    "id" TEXT NOT NULL,
    "ref" TEXT NOT NULL,
    "name" TEXT,
    "organizationOid" BIGINT NOT NULL,
    "archivedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Project_pkey" PRIMARY KEY ("oid")
);

-- CreateTable
CREATE TABLE "Instance" (
    "oid" BIGINT NOT NULL,
    "id" TEXT NOT NULL,
    "ref" TEXT NOT NULL,
    "name" TEXT,
    "organizationOid" BIGINT NOT NULL,
    "projectOid" BIGINT NOT NULL,
    "archivedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Instance_pkey" PRIMARY KEY ("oid")
);

-- CreateIndex
CREATE UNIQUE INDEX "Destination_id_key" ON "Destination"("id");

-- CreateIndex
CREATE UNIQUE INDEX "Destination_legacyAuditLogStreamId_key" ON "Destination"("legacyAuditLogStreamId");

-- CreateIndex
CREATE INDEX "Destination_organizationOid_deletedAt_idx" ON "Destination"("organizationOid", "deletedAt");

-- CreateIndex
CREATE UNIQUE INDEX "Source_id_key" ON "Source"("id");

-- CreateIndex
CREATE UNIQUE INDEX "Source_organizationOid_kind_key" ON "Source"("organizationOid", "kind");

-- CreateIndex
CREATE UNIQUE INDEX "Target_id_key" ON "Target"("id");

-- CreateIndex
CREATE INDEX "Target_destinationOid_idx" ON "Target"("destinationOid");

-- CreateIndex
CREATE UNIQUE INDEX "Target_sourceOid_destinationOid_key" ON "Target"("sourceOid", "destinationOid");

-- CreateIndex
CREATE INDEX "Chunk_createdAt_idx" ON "Chunk"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Chunk_sourceOid_seq_key" ON "Chunk"("sourceOid", "seq");

-- CreateIndex
CREATE UNIQUE INDEX "Chunk_sourceOid_idempotencyKey_key" ON "Chunk"("sourceOid", "idempotencyKey");

-- CreateIndex
CREATE UNIQUE INDEX "DeliveryRun_id_key" ON "DeliveryRun"("id");

-- CreateIndex
CREATE INDEX "DeliveryRun_targetOid_createdAt_idx" ON "DeliveryRun"("targetOid", "createdAt");

-- CreateIndex
CREATE INDEX "DeliveryRun_createdAt_idx" ON "DeliveryRun"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "ExportEvent_id_key" ON "ExportEvent"("id");

-- CreateIndex
CREATE INDEX "ExportEvent_destinationOid_createdAt_idx" ON "ExportEvent"("destinationOid", "createdAt");

-- CreateIndex
CREATE INDEX "ExportEvent_organizationOid_createdAt_idx" ON "ExportEvent"("organizationOid", "createdAt");

-- CreateIndex
CREATE INDEX "ExportEvent_createdAt_idx" ON "ExportEvent"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Organization_id_key" ON "Organization"("id");

-- CreateIndex
CREATE UNIQUE INDEX "Organization_ref_key" ON "Organization"("ref");

-- CreateIndex
CREATE UNIQUE INDEX "Project_id_key" ON "Project"("id");

-- CreateIndex
CREATE UNIQUE INDEX "Project_ref_key" ON "Project"("ref");

-- CreateIndex
CREATE INDEX "Project_organizationOid_idx" ON "Project"("organizationOid");

-- CreateIndex
CREATE UNIQUE INDEX "Instance_id_key" ON "Instance"("id");

-- CreateIndex
CREATE UNIQUE INDEX "Instance_ref_key" ON "Instance"("ref");

-- CreateIndex
CREATE INDEX "Instance_organizationOid_idx" ON "Instance"("organizationOid");

-- CreateIndex
CREATE INDEX "Instance_projectOid_idx" ON "Instance"("projectOid");

-- AddForeignKey
ALTER TABLE "Destination" ADD CONSTRAINT "Destination_organizationOid_fkey" FOREIGN KEY ("organizationOid") REFERENCES "Organization"("oid") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Source" ADD CONSTRAINT "Source_organizationOid_fkey" FOREIGN KEY ("organizationOid") REFERENCES "Organization"("oid") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Target" ADD CONSTRAINT "Target_organizationOid_fkey" FOREIGN KEY ("organizationOid") REFERENCES "Organization"("oid") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Target" ADD CONSTRAINT "Target_sourceOid_fkey" FOREIGN KEY ("sourceOid") REFERENCES "Source"("oid") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Target" ADD CONSTRAINT "Target_destinationOid_fkey" FOREIGN KEY ("destinationOid") REFERENCES "Destination"("oid") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Chunk" ADD CONSTRAINT "Chunk_organizationOid_fkey" FOREIGN KEY ("organizationOid") REFERENCES "Organization"("oid") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Chunk" ADD CONSTRAINT "Chunk_sourceOid_fkey" FOREIGN KEY ("sourceOid") REFERENCES "Source"("oid") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DeliveryRun" ADD CONSTRAINT "DeliveryRun_targetOid_fkey" FOREIGN KEY ("targetOid") REFERENCES "Target"("oid") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExportEvent" ADD CONSTRAINT "ExportEvent_organizationOid_fkey" FOREIGN KEY ("organizationOid") REFERENCES "Organization"("oid") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExportEvent" ADD CONSTRAINT "ExportEvent_destinationOid_fkey" FOREIGN KEY ("destinationOid") REFERENCES "Destination"("oid") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExportEvent" ADD CONSTRAINT "ExportEvent_targetOid_fkey" FOREIGN KEY ("targetOid") REFERENCES "Target"("oid") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Project" ADD CONSTRAINT "Project_organizationOid_fkey" FOREIGN KEY ("organizationOid") REFERENCES "Organization"("oid") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Instance" ADD CONSTRAINT "Instance_organizationOid_fkey" FOREIGN KEY ("organizationOid") REFERENCES "Organization"("oid") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Instance" ADD CONSTRAINT "Instance_projectOid_fkey" FOREIGN KEY ("projectOid") REFERENCES "Project"("oid") ON DELETE RESTRICT ON UPDATE CASCADE;
