-- Limits and model access policies now belong to a ruleset. Earlier rows have no ruleset to move
-- to, so they are removed; alerts and rules cascade with them.
DELETE FROM "Limit";
DELETE FROM "ModelAccessPolicy";

-- CreateEnum
CREATE TYPE "LimitPool" AS ENUM ('member', 'shared');

-- CreateEnum
CREATE TYPE "RulesetKind" AS ENUM ('global', 'shared', 'custom');

-- CreateEnum
CREATE TYPE "RulesetSubjectKind" AS ENUM ('consumer_group', 'consumer', 'token');

-- AlterEnum
ALTER TYPE "ModelAccessTargetKind" ADD VALUE 'virtual_model';

-- DropForeignKey
ALTER TABLE "ModelAccessPolicy" DROP CONSTRAINT "ModelAccessPolicy_tokenOid_fkey";

-- DropForeignKey
ALTER TABLE "ModelAccessPolicy" DROP CONSTRAINT "ModelAccessPolicy_consumerOid_fkey";

-- DropForeignKey
ALTER TABLE "Limit" DROP CONSTRAINT "Limit_tokenOid_fkey";

-- DropForeignKey
ALTER TABLE "Limit" DROP CONSTRAINT "Limit_consumerOid_fkey";

-- DropIndex
DROP INDEX "ModelAccessPolicy_ownerKey_key";

-- DropIndex
DROP INDEX "ModelAccessPolicy_tokenOid_key";

-- DropIndex
DROP INDEX "ModelAccessPolicy_consumerOid_key";

-- DropIndex
DROP INDEX "ModelAccessPolicy_instanceOid_scope_idx";

-- DropIndex
DROP INDEX "Limit_instanceOid_scope_oid_idx";

-- DropIndex
DROP INDEX "Limit_tokenOid_idx";

-- DropIndex
DROP INDEX "Limit_consumerOid_idx";

-- DropIndex
DROP INDEX "Limit_ownerKey_metric_interval_mode_key";

-- DropIndex
DROP INDEX "LimitAlert_instanceOid_scope_oid_idx";

-- AlterTable
ALTER TABLE "GatewayToken" DROP COLUMN "allowedModels",
DROP COLUMN "guardrails";

-- AlterTable
ALTER TABLE "ModelAccessPolicy" DROP COLUMN "consumerOid",
DROP COLUMN "ownerKey",
DROP COLUMN "scope",
DROP COLUMN "tokenOid",
ADD COLUMN     "rulesetOid" BIGINT NOT NULL,
ALTER COLUMN "modelDefault" DROP NOT NULL,
ALTER COLUMN "modelDefault" DROP DEFAULT,
ALTER COLUMN "providerDefault" DROP NOT NULL,
ALTER COLUMN "providerDefault" DROP DEFAULT;

-- AlterTable
ALTER TABLE "ModelAccessRule" ADD COLUMN     "enforced" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "Limit" DROP COLUMN "consumerOid",
DROP COLUMN "ownerKey",
DROP COLUMN "scope",
DROP COLUMN "tokenOid",
ADD COLUMN     "enforced" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "pool" "LimitPool" NOT NULL DEFAULT 'member',
ADD COLUMN     "rulesetOid" BIGINT NOT NULL;

-- AlterTable
ALTER TABLE "LimitAlert" DROP COLUMN "scope";

-- DropEnum
DROP TYPE "LimitScope";

-- CreateTable
CREATE TABLE "Ruleset" (
    "oid" BIGINT NOT NULL,
    "id" TEXT NOT NULL,
    "kind" "RulesetKind" NOT NULL,
    "name" TEXT,
    "description" TEXT,
    "priority" INTEGER NOT NULL DEFAULT 0,
    "revision" INTEGER NOT NULL DEFAULT 0,
    "config" JSONB NOT NULL DEFAULT '{}',
    "globalInstanceOid" BIGINT,
    "createdByRef" TEXT,
    "archivedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "instanceOid" BIGINT NOT NULL,
    "ownerTokenOid" BIGINT,
    "ownerConsumerOid" BIGINT,

    CONSTRAINT "Ruleset_pkey" PRIMARY KEY ("oid")
);

-- CreateTable
CREATE TABLE "RulesetAssignment" (
    "oid" BIGINT NOT NULL,
    "id" TEXT NOT NULL,
    "subjectKind" "RulesetSubjectKind" NOT NULL,
    "createdByRef" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "rulesetOid" BIGINT NOT NULL,
    "consumerGroupOid" BIGINT,
    "consumerOid" BIGINT,
    "tokenOid" BIGINT,
    "instanceOid" BIGINT NOT NULL,

    CONSTRAINT "RulesetAssignment_pkey" PRIMARY KEY ("oid")
);

-- CreateTable
CREATE TABLE "ConsumerGroup" (
    "oid" BIGINT NOT NULL,
    "id" TEXT NOT NULL,
    "ref" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "ssoManaged" BOOLEAN NOT NULL DEFAULT false,
    "membersSyncedAt" TIMESTAMP(3),
    "deletedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "instanceOid" BIGINT NOT NULL,

    CONSTRAINT "ConsumerGroup_pkey" PRIMARY KEY ("oid")
);

-- CreateTable
CREATE TABLE "ConsumerGroupMember" (
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "groupOid" BIGINT NOT NULL,
    "consumerOid" BIGINT NOT NULL,

    CONSTRAINT "ConsumerGroupMember_pkey" PRIMARY KEY ("groupOid","consumerOid")
);

-- CreateIndex
CREATE UNIQUE INDEX "Ruleset_id_key" ON "Ruleset"("id");

-- CreateIndex
CREATE UNIQUE INDEX "Ruleset_globalInstanceOid_key" ON "Ruleset"("globalInstanceOid");

-- CreateIndex
CREATE UNIQUE INDEX "Ruleset_ownerTokenOid_key" ON "Ruleset"("ownerTokenOid");

-- CreateIndex
CREATE UNIQUE INDEX "Ruleset_ownerConsumerOid_key" ON "Ruleset"("ownerConsumerOid");

-- CreateIndex
CREATE INDEX "Ruleset_instanceOid_kind_archivedAt_priority_idx" ON "Ruleset"("instanceOid", "kind", "archivedAt", "priority");

-- CreateIndex
CREATE UNIQUE INDEX "RulesetAssignment_id_key" ON "RulesetAssignment"("id");

-- CreateIndex
CREATE INDEX "RulesetAssignment_consumerGroupOid_idx" ON "RulesetAssignment"("consumerGroupOid");

-- CreateIndex
CREATE INDEX "RulesetAssignment_consumerOid_idx" ON "RulesetAssignment"("consumerOid");

-- CreateIndex
CREATE INDEX "RulesetAssignment_tokenOid_idx" ON "RulesetAssignment"("tokenOid");

-- CreateIndex
CREATE INDEX "RulesetAssignment_instanceOid_idx" ON "RulesetAssignment"("instanceOid");

-- CreateIndex
CREATE UNIQUE INDEX "RulesetAssignment_rulesetOid_consumerGroupOid_key" ON "RulesetAssignment"("rulesetOid", "consumerGroupOid");

-- CreateIndex
CREATE UNIQUE INDEX "RulesetAssignment_rulesetOid_consumerOid_key" ON "RulesetAssignment"("rulesetOid", "consumerOid");

-- CreateIndex
CREATE UNIQUE INDEX "RulesetAssignment_rulesetOid_tokenOid_key" ON "RulesetAssignment"("rulesetOid", "tokenOid");

-- CreateIndex
CREATE UNIQUE INDEX "ConsumerGroup_id_key" ON "ConsumerGroup"("id");

-- CreateIndex
CREATE INDEX "ConsumerGroup_deletedAt_membersSyncedAt_oid_idx" ON "ConsumerGroup"("deletedAt", "membersSyncedAt", "oid");

-- CreateIndex
CREATE UNIQUE INDEX "ConsumerGroup_instanceOid_ref_key" ON "ConsumerGroup"("instanceOid", "ref");

-- CreateIndex
CREATE INDEX "ConsumerGroupMember_consumerOid_idx" ON "ConsumerGroupMember"("consumerOid");

-- CreateIndex
CREATE UNIQUE INDEX "ModelAccessPolicy_rulesetOid_key" ON "ModelAccessPolicy"("rulesetOid");

-- CreateIndex
CREATE INDEX "ModelAccessPolicy_instanceOid_idx" ON "ModelAccessPolicy"("instanceOid");

-- CreateIndex
CREATE INDEX "Limit_instanceOid_oid_idx" ON "Limit"("instanceOid", "oid");

-- CreateIndex
CREATE UNIQUE INDEX "Limit_rulesetOid_metric_interval_mode_pool_key" ON "Limit"("rulesetOid", "metric", "interval", "mode", "pool");

-- CreateIndex
CREATE INDEX "LimitAlert_instanceOid_oid_idx" ON "LimitAlert"("instanceOid", "oid");

-- AddForeignKey
ALTER TABLE "ModelAccessPolicy" ADD CONSTRAINT "ModelAccessPolicy_rulesetOid_fkey" FOREIGN KEY ("rulesetOid") REFERENCES "Ruleset"("oid") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Limit" ADD CONSTRAINT "Limit_rulesetOid_fkey" FOREIGN KEY ("rulesetOid") REFERENCES "Ruleset"("oid") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Ruleset" ADD CONSTRAINT "Ruleset_instanceOid_fkey" FOREIGN KEY ("instanceOid") REFERENCES "Instance"("oid") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Ruleset" ADD CONSTRAINT "Ruleset_ownerTokenOid_fkey" FOREIGN KEY ("ownerTokenOid") REFERENCES "GatewayToken"("oid") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Ruleset" ADD CONSTRAINT "Ruleset_ownerConsumerOid_fkey" FOREIGN KEY ("ownerConsumerOid") REFERENCES "Consumer"("oid") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RulesetAssignment" ADD CONSTRAINT "RulesetAssignment_rulesetOid_fkey" FOREIGN KEY ("rulesetOid") REFERENCES "Ruleset"("oid") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RulesetAssignment" ADD CONSTRAINT "RulesetAssignment_consumerGroupOid_fkey" FOREIGN KEY ("consumerGroupOid") REFERENCES "ConsumerGroup"("oid") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RulesetAssignment" ADD CONSTRAINT "RulesetAssignment_consumerOid_fkey" FOREIGN KEY ("consumerOid") REFERENCES "Consumer"("oid") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RulesetAssignment" ADD CONSTRAINT "RulesetAssignment_tokenOid_fkey" FOREIGN KEY ("tokenOid") REFERENCES "GatewayToken"("oid") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RulesetAssignment" ADD CONSTRAINT "RulesetAssignment_instanceOid_fkey" FOREIGN KEY ("instanceOid") REFERENCES "Instance"("oid") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ConsumerGroup" ADD CONSTRAINT "ConsumerGroup_instanceOid_fkey" FOREIGN KEY ("instanceOid") REFERENCES "Instance"("oid") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ConsumerGroupMember" ADD CONSTRAINT "ConsumerGroupMember_groupOid_fkey" FOREIGN KEY ("groupOid") REFERENCES "ConsumerGroup"("oid") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ConsumerGroupMember" ADD CONSTRAINT "ConsumerGroupMember_consumerOid_fkey" FOREIGN KEY ("consumerOid") REFERENCES "Consumer"("oid") ON DELETE CASCADE ON UPDATE CASCADE;
