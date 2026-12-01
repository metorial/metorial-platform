-- CreateEnum
CREATE TYPE "GatewayTokenKind" AS ENUM ('standard', 'playground');

-- CreateEnum
CREATE TYPE "SpendAlertScope" AS ENUM ('instance', 'token', 'consumer');

-- CreateEnum
CREATE TYPE "ResponseCacheEntryStatus" AS ENUM ('pending', 'ready');

-- CreateEnum
CREATE TYPE "ProviderConnectionCheckOutcome" AS ENUM ('valid', 'invalid', 'unreachable');

-- CreateEnum
CREATE TYPE "LogDrainProvider" AS ENUM ('webhook', 'otlp', 'datadog', 'splunk', 's3');

-- CreateEnum
CREATE TYPE "LogDrainStatus" AS ENUM ('active', 'paused_by_user', 'paused_by_error');

-- DropIndex
DROP INDEX "GatewayToken_instanceOid_idx";

-- AlterTable
ALTER TABLE "GatewayToken" ADD COLUMN     "createdByRef" TEXT,
ADD COLUMN     "guardrails" JSONB,
ADD COLUMN     "kind" "GatewayTokenKind" NOT NULL DEFAULT 'standard',
ADD COLUMN     "lastUsedUserAgent" TEXT,
ADD COLUMN     "playground" JSONB;

-- AlterTable
ALTER TABLE "ProviderConnection" ADD COLUMN     "lastCheckOutcome" "ProviderConnectionCheckOutcome";

-- CreateTable
CREATE TABLE "ConsumerLimits" (
    "oid" BIGINT NOT NULL,
    "consumerRef" TEXT NOT NULL,
    "limits" JSONB NOT NULL DEFAULT '[]',
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "instanceOid" BIGINT NOT NULL,

    CONSTRAINT "ConsumerLimits_pkey" PRIMARY KEY ("oid")
);

-- CreateTable
CREATE TABLE "SpendAlert" (
    "oid" BIGINT NOT NULL,
    "id" TEXT NOT NULL,
    "scope" "SpendAlertScope" NOT NULL,
    "limitId" TEXT NOT NULL,
    "consumerRef" TEXT,
    "thresholds" INTEGER[],
    "notifyAdmins" BOOLEAN NOT NULL DEFAULT true,
    "memberRefs" TEXT[],
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "tokenOid" BIGINT,
    "instanceOid" BIGINT NOT NULL,

    CONSTRAINT "SpendAlert_pkey" PRIMARY KEY ("oid")
);

-- CreateTable
CREATE TABLE "SpendAlertTrigger" (
    "oid" BIGINT NOT NULL,
    "id" TEXT NOT NULL,
    "windowStart" TIMESTAMP(3) NOT NULL,
    "windowEnd" TIMESTAMP(3) NOT NULL,
    "threshold" INTEGER NOT NULL,
    "usedUsd" DOUBLE PRECISION NOT NULL,
    "limitUsd" DOUBLE PRECISION NOT NULL,
    "enforced" BOOLEAN NOT NULL,
    "notified" BOOLEAN NOT NULL DEFAULT false,
    "deliveredAt" TIMESTAMP(3),
    "deliveryError" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "alertOid" BIGINT NOT NULL,

    CONSTRAINT "SpendAlertTrigger_pkey" PRIMARY KEY ("oid")
);

-- CreateTable
CREATE TABLE "ResponseCacheEntry" (
    "oid" BIGINT NOT NULL,
    "id" TEXT NOT NULL,
    "keyHash" TEXT NOT NULL,
    "status" "ResponseCacheEntryStatus" NOT NULL DEFAULT 'pending',
    "objectKey" TEXT NOT NULL,
    "sizeBytes" INTEGER,
    "sourceLogId" TEXT NOT NULL,
    "model" JSONB NOT NULL,
    "usage" JSONB NOT NULL,
    "billedCostUsd" DOUBLE PRECISION NOT NULL,
    "hitCount" INTEGER NOT NULL DEFAULT 0,
    "lastHitAt" TIMESTAMP(3),
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "tokenOid" BIGINT,
    "instanceOid" BIGINT NOT NULL,

    CONSTRAINT "ResponseCacheEntry_pkey" PRIMARY KEY ("oid")
);

-- CreateTable
CREATE TABLE "ResponseCacheGarbage" (
    "oid" BIGINT NOT NULL,
    "objectKey" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ResponseCacheGarbage_pkey" PRIMARY KEY ("oid")
);

-- CreateTable
CREATE TABLE "LogDrain" (
    "oid" BIGINT NOT NULL,
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "provider" "LogDrainProvider" NOT NULL,
    "config" JSONB NOT NULL,
    "nebulaSecretId" TEXT NOT NULL,
    "secretHint" TEXT,
    "filter" JSONB NOT NULL DEFAULT '{}',
    "includeContent" BOOLEAN NOT NULL DEFAULT false,
    "status" "LogDrainStatus" NOT NULL DEFAULT 'active',
    "statusMessage" TEXT,
    "lastDeliveredAt" TIMESTAMP(3),
    "lagSeconds" INTEGER,
    "deletedAt" TIMESTAMP(3),
    "changedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "organizationOid" BIGINT NOT NULL,
    "instanceOid" BIGINT NOT NULL,

    CONSTRAINT "LogDrain_pkey" PRIMARY KEY ("oid")
);

-- CreateTable
CREATE TABLE "GatewayEventOutbox" (
    "oid" BIGINT NOT NULL,
    "id" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "instanceOid" BIGINT NOT NULL,

    CONSTRAINT "GatewayEventOutbox_pkey" PRIMARY KEY ("oid")
);

-- CreateIndex
CREATE UNIQUE INDEX "ConsumerLimits_instanceOid_consumerRef_key" ON "ConsumerLimits"("instanceOid", "consumerRef");

-- CreateIndex
CREATE UNIQUE INDEX "SpendAlert_id_key" ON "SpendAlert"("id");

-- CreateIndex
CREATE INDEX "SpendAlert_instanceOid_idx" ON "SpendAlert"("instanceOid");

-- CreateIndex
CREATE INDEX "SpendAlert_tokenOid_idx" ON "SpendAlert"("tokenOid");

-- CreateIndex
CREATE UNIQUE INDEX "SpendAlertTrigger_id_key" ON "SpendAlertTrigger"("id");

-- CreateIndex
CREATE INDEX "SpendAlertTrigger_deliveredAt_idx" ON "SpendAlertTrigger"("deliveredAt");

-- CreateIndex
CREATE INDEX "SpendAlertTrigger_createdAt_idx" ON "SpendAlertTrigger"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "SpendAlertTrigger_alertOid_windowStart_threshold_key" ON "SpendAlertTrigger"("alertOid", "windowStart", "threshold");

-- CreateIndex
CREATE UNIQUE INDEX "ResponseCacheEntry_id_key" ON "ResponseCacheEntry"("id");

-- CreateIndex
CREATE INDEX "ResponseCacheEntry_instanceOid_tokenOid_idx" ON "ResponseCacheEntry"("instanceOid", "tokenOid");

-- CreateIndex
CREATE INDEX "ResponseCacheEntry_expiresAt_idx" ON "ResponseCacheEntry"("expiresAt");

-- CreateIndex
CREATE INDEX "ResponseCacheEntry_status_createdAt_idx" ON "ResponseCacheEntry"("status", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "ResponseCacheEntry_instanceOid_keyHash_key" ON "ResponseCacheEntry"("instanceOid", "keyHash");

-- CreateIndex
CREATE INDEX "ResponseCacheGarbage_createdAt_idx" ON "ResponseCacheGarbage"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "LogDrain_id_key" ON "LogDrain"("id");

-- CreateIndex
CREATE INDEX "LogDrain_instanceOid_idx" ON "LogDrain"("instanceOid");

-- CreateIndex
CREATE INDEX "LogDrain_status_oid_idx" ON "LogDrain"("status", "oid");

-- CreateIndex
CREATE INDEX "LogDrain_changedAt_oid_idx" ON "LogDrain"("changedAt", "oid");

-- CreateIndex
CREATE UNIQUE INDEX "GatewayEventOutbox_id_key" ON "GatewayEventOutbox"("id");

-- CreateIndex
CREATE INDEX "GatewayEventOutbox_createdAt_idx" ON "GatewayEventOutbox"("createdAt");

-- CreateIndex
CREATE INDEX "GatewayToken_instanceOid_kind_idx" ON "GatewayToken"("instanceOid", "kind");

-- CreateIndex
CREATE INDEX "GatewayToken_kind_expiresAt_idx" ON "GatewayToken"("kind", "expiresAt");

-- AddForeignKey
ALTER TABLE "ConsumerLimits" ADD CONSTRAINT "ConsumerLimits_instanceOid_fkey" FOREIGN KEY ("instanceOid") REFERENCES "Instance"("oid") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SpendAlert" ADD CONSTRAINT "SpendAlert_tokenOid_fkey" FOREIGN KEY ("tokenOid") REFERENCES "GatewayToken"("oid") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SpendAlert" ADD CONSTRAINT "SpendAlert_instanceOid_fkey" FOREIGN KEY ("instanceOid") REFERENCES "Instance"("oid") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SpendAlertTrigger" ADD CONSTRAINT "SpendAlertTrigger_alertOid_fkey" FOREIGN KEY ("alertOid") REFERENCES "SpendAlert"("oid") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ResponseCacheEntry" ADD CONSTRAINT "ResponseCacheEntry_instanceOid_fkey" FOREIGN KEY ("instanceOid") REFERENCES "Instance"("oid") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LogDrain" ADD CONSTRAINT "LogDrain_organizationOid_fkey" FOREIGN KEY ("organizationOid") REFERENCES "Organization"("oid") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LogDrain" ADD CONSTRAINT "LogDrain_instanceOid_fkey" FOREIGN KEY ("instanceOid") REFERENCES "Instance"("oid") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GatewayEventOutbox" ADD CONSTRAINT "GatewayEventOutbox_instanceOid_fkey" FOREIGN KEY ("instanceOid") REFERENCES "Instance"("oid") ON DELETE RESTRICT ON UPDATE CASCADE;
