-- CreateEnum
CREATE TYPE "LimitScope" AS ENUM ('instance', 'token', 'consumer');

-- CreateEnum
CREATE TYPE "LimitMetric" AS ENUM ('requests', 'tokens', 'spend_usd');

-- CreateEnum
CREATE TYPE "LimitInterval" AS ENUM ('minute', 'hour', 'day', 'month');

-- CreateEnum
CREATE TYPE "LimitMode" AS ENUM ('enforce', 'monitor');

-- DropForeignKey
ALTER TABLE "SpendAlert" DROP CONSTRAINT "SpendAlert_tokenOid_fkey";

-- DropForeignKey
ALTER TABLE "SpendAlert" DROP CONSTRAINT "SpendAlert_consumerOid_fkey";

-- DropForeignKey
ALTER TABLE "SpendAlert" DROP CONSTRAINT "SpendAlert_instanceOid_fkey";

-- DropForeignKey
ALTER TABLE "SpendAlertTrigger" DROP CONSTRAINT "SpendAlertTrigger_alertOid_fkey";

-- AlterTable
ALTER TABLE "GatewayToken" DROP COLUMN "limits";

-- AlterTable
ALTER TABLE "Consumer" DROP COLUMN "limits";

-- AlterTable
ALTER TABLE "Instance" DROP COLUMN "limits";

-- DropTable
DROP TABLE "SpendAlert";

-- DropTable
DROP TABLE "SpendAlertTrigger";

-- DropEnum
DROP TYPE "SpendAlertScope";

-- CreateTable
CREATE TABLE "Limit" (
    "oid" BIGINT NOT NULL,
    "id" TEXT NOT NULL,
    "name" TEXT,
    "scope" "LimitScope" NOT NULL,
    "ownerKey" TEXT NOT NULL,
    "metric" "LimitMetric" NOT NULL,
    "interval" "LimitInterval" NOT NULL,
    "mode" "LimitMode" NOT NULL,
    "amount" DOUBLE PRECISION NOT NULL,
    "createdByRef" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "instanceOid" BIGINT NOT NULL,
    "tokenOid" BIGINT,
    "consumerOid" BIGINT,

    CONSTRAINT "Limit_pkey" PRIMARY KEY ("oid")
);

-- CreateTable
CREATE TABLE "LimitAlert" (
    "oid" BIGINT NOT NULL,
    "id" TEXT NOT NULL,
    "name" TEXT,
    "scope" "LimitScope" NOT NULL,
    "thresholds" INTEGER[],
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "createdByRef" TEXT,
    "nextEvaluateAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "limitOid" BIGINT NOT NULL,
    "instanceOid" BIGINT NOT NULL,

    CONSTRAINT "LimitAlert_pkey" PRIMARY KEY ("oid")
);

-- CreateTable
CREATE TABLE "LimitAlertRecipient" (
    "oid" BIGINT NOT NULL,
    "id" TEXT NOT NULL,
    "memberRef" TEXT NOT NULL,
    "createdByRef" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "alertOid" BIGINT NOT NULL,

    CONSTRAINT "LimitAlertRecipient_pkey" PRIMARY KEY ("oid")
);

-- CreateTable
CREATE TABLE "InstanceAlertRecipient" (
    "oid" BIGINT NOT NULL,
    "id" TEXT NOT NULL,
    "memberRef" TEXT NOT NULL,
    "createdByRef" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "instanceOid" BIGINT NOT NULL,

    CONSTRAINT "InstanceAlertRecipient_pkey" PRIMARY KEY ("oid")
);

-- CreateTable
CREATE TABLE "LimitAlertTrigger" (
    "oid" BIGINT NOT NULL,
    "id" TEXT NOT NULL,
    "metric" "LimitMetric" NOT NULL,
    "windowStart" TIMESTAMP(3) NOT NULL,
    "windowEnd" TIMESTAMP(3) NOT NULL,
    "threshold" INTEGER NOT NULL,
    "used" DOUBLE PRECISION NOT NULL,
    "amount" DOUBLE PRECISION NOT NULL,
    "enforced" BOOLEAN NOT NULL,
    "notified" BOOLEAN NOT NULL DEFAULT false,
    "deliveredAt" TIMESTAMP(3),
    "deliveryError" TEXT,
    "recipientCount" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "alertOid" BIGINT NOT NULL,

    CONSTRAINT "LimitAlertTrigger_pkey" PRIMARY KEY ("oid")
);

-- CreateIndex
CREATE UNIQUE INDEX "Limit_id_key" ON "Limit"("id");

-- CreateIndex
CREATE INDEX "Limit_instanceOid_scope_oid_idx" ON "Limit"("instanceOid", "scope", "oid");

-- CreateIndex
CREATE INDEX "Limit_tokenOid_idx" ON "Limit"("tokenOid");

-- CreateIndex
CREATE INDEX "Limit_consumerOid_idx" ON "Limit"("consumerOid");

-- CreateIndex
CREATE UNIQUE INDEX "Limit_ownerKey_metric_interval_mode_key" ON "Limit"("ownerKey", "metric", "interval", "mode");

-- CreateIndex
CREATE UNIQUE INDEX "LimitAlert_id_key" ON "LimitAlert"("id");

-- CreateIndex
CREATE INDEX "LimitAlert_limitOid_idx" ON "LimitAlert"("limitOid");

-- CreateIndex
CREATE INDEX "LimitAlert_instanceOid_scope_oid_idx" ON "LimitAlert"("instanceOid", "scope", "oid");

-- CreateIndex
CREATE INDEX "LimitAlert_enabled_nextEvaluateAt_oid_idx" ON "LimitAlert"("enabled", "nextEvaluateAt", "oid");

-- CreateIndex
CREATE UNIQUE INDEX "LimitAlertRecipient_id_key" ON "LimitAlertRecipient"("id");

-- CreateIndex
CREATE INDEX "LimitAlertRecipient_memberRef_idx" ON "LimitAlertRecipient"("memberRef");

-- CreateIndex
CREATE UNIQUE INDEX "LimitAlertRecipient_alertOid_memberRef_key" ON "LimitAlertRecipient"("alertOid", "memberRef");

-- CreateIndex
CREATE UNIQUE INDEX "InstanceAlertRecipient_id_key" ON "InstanceAlertRecipient"("id");

-- CreateIndex
CREATE INDEX "InstanceAlertRecipient_memberRef_idx" ON "InstanceAlertRecipient"("memberRef");

-- CreateIndex
CREATE UNIQUE INDEX "InstanceAlertRecipient_instanceOid_memberRef_key" ON "InstanceAlertRecipient"("instanceOid", "memberRef");

-- CreateIndex
CREATE UNIQUE INDEX "LimitAlertTrigger_id_key" ON "LimitAlertTrigger"("id");

-- CreateIndex
CREATE INDEX "LimitAlertTrigger_notified_deliveredAt_oid_idx" ON "LimitAlertTrigger"("notified", "deliveredAt", "oid");

-- CreateIndex
CREATE INDEX "LimitAlertTrigger_windowEnd_idx" ON "LimitAlertTrigger"("windowEnd");

-- CreateIndex
CREATE INDEX "LimitAlertTrigger_alertOid_createdAt_idx" ON "LimitAlertTrigger"("alertOid", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "LimitAlertTrigger_alertOid_windowStart_threshold_key" ON "LimitAlertTrigger"("alertOid", "windowStart", "threshold");

-- AddForeignKey
ALTER TABLE "Limit" ADD CONSTRAINT "Limit_instanceOid_fkey" FOREIGN KEY ("instanceOid") REFERENCES "Instance"("oid") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Limit" ADD CONSTRAINT "Limit_tokenOid_fkey" FOREIGN KEY ("tokenOid") REFERENCES "GatewayToken"("oid") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Limit" ADD CONSTRAINT "Limit_consumerOid_fkey" FOREIGN KEY ("consumerOid") REFERENCES "Consumer"("oid") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LimitAlert" ADD CONSTRAINT "LimitAlert_limitOid_fkey" FOREIGN KEY ("limitOid") REFERENCES "Limit"("oid") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LimitAlert" ADD CONSTRAINT "LimitAlert_instanceOid_fkey" FOREIGN KEY ("instanceOid") REFERENCES "Instance"("oid") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LimitAlertRecipient" ADD CONSTRAINT "LimitAlertRecipient_alertOid_fkey" FOREIGN KEY ("alertOid") REFERENCES "LimitAlert"("oid") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InstanceAlertRecipient" ADD CONSTRAINT "InstanceAlertRecipient_instanceOid_fkey" FOREIGN KEY ("instanceOid") REFERENCES "Instance"("oid") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LimitAlertTrigger" ADD CONSTRAINT "LimitAlertTrigger_alertOid_fkey" FOREIGN KEY ("alertOid") REFERENCES "LimitAlert"("oid") ON DELETE CASCADE ON UPDATE CASCADE;
