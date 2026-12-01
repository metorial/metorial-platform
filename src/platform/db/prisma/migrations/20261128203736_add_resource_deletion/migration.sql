-- CreateEnum
CREATE TYPE "ResourceDeletionResourceType" AS ENUM ('organization', 'project', 'instance');

-- CreateEnum
CREATE TYPE "ResourceDeletionStatus" AS ENUM ('scheduled', 'cancelled', 'superseded', 'purging', 'finalizing', 'completed');

-- CreateEnum
CREATE TYPE "ResourceDeletionSource" AS ENUM ('dashboard', 'admin', 'enterprise_admin', 'system');

-- CreateEnum
CREATE TYPE "ResourceDeletionStepStage" AS ENUM ('purge', 'finalize');

-- CreateEnum
CREATE TYPE "ResourceDeletionStepStatus" AS ENUM ('pending', 'running', 'waiting', 'completed', 'failed');

-- AlterEnum
ALTER TYPE "InstanceStatus" ADD VALUE 'pending_deletion';

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "OrganizationStatus" ADD VALUE 'pending_deletion';
ALTER TYPE "OrganizationStatus" ADD VALUE 'banned';

-- AlterEnum
ALTER TYPE "ProjectStatus" ADD VALUE 'pending_deletion';

-- AlterTable
ALTER TABLE "Instance" ADD COLUMN     "purgedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "Organization" ADD COLUMN     "banReason" TEXT,
ADD COLUMN     "bannedAt" TIMESTAMP(3),
ADD COLUMN     "purgedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "Project" ADD COLUMN     "purgedAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "ResourceDeletion" (
    "oid" BIGSERIAL NOT NULL,
    "id" TEXT NOT NULL,
    "resourceType" "ResourceDeletionResourceType" NOT NULL,
    "resourceId" TEXT NOT NULL,
    "nameSnapshot" TEXT,
    "organizationOid" BIGINT NOT NULL,
    "projectOid" BIGINT,
    "instanceOid" BIGINT,
    "status" "ResourceDeletionStatus" NOT NULL,
    "source" "ResourceDeletionSource" NOT NULL,
    "reason" TEXT,
    "immediate" BOOLEAN NOT NULL DEFAULT false,
    "requestedByActorOid" BIGINT,
    "requestedByAdminId" TEXT,
    "parentDeletionOid" BIGINT,
    "scheduledFor" TIMESTAMP(3) NOT NULL,
    "finalizeAfter" TIMESTAMP(3) NOT NULL,
    "purgeStartedAt" TIMESTAMP(3),
    "purgedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "cancelledAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ResourceDeletion_pkey" PRIMARY KEY ("oid")
);

-- CreateTable
CREATE TABLE "ResourceDeletionStep" (
    "oid" BIGSERIAL NOT NULL,
    "handlerKey" TEXT NOT NULL,
    "stage" "ResourceDeletionStepStage" NOT NULL,
    "status" "ResourceDeletionStepStatus" NOT NULL,
    "cursor" JSONB,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "deletedCount" BIGINT NOT NULL DEFAULT 0,
    "lastError" TEXT,
    "deletionOid" BIGINT NOT NULL,
    "startedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ResourceDeletionStep_pkey" PRIMARY KEY ("oid")
);

-- CreateIndex
CREATE UNIQUE INDEX "ResourceDeletion_id_key" ON "ResourceDeletion"("id");

-- CreateIndex
CREATE INDEX "ResourceDeletion_status_scheduledFor_idx" ON "ResourceDeletion"("status", "scheduledFor");

-- CreateIndex
CREATE INDEX "ResourceDeletion_status_finalizeAfter_idx" ON "ResourceDeletion"("status", "finalizeAfter");

-- CreateIndex
CREATE INDEX "ResourceDeletion_organizationOid_idx" ON "ResourceDeletion"("organizationOid");

-- CreateIndex
CREATE INDEX "ResourceDeletion_resourceType_resourceId_idx" ON "ResourceDeletion"("resourceType", "resourceId");

-- CreateIndex
CREATE INDEX "ResourceDeletionStep_status_updatedAt_idx" ON "ResourceDeletionStep"("status", "updatedAt");

-- CreateIndex
CREATE UNIQUE INDEX "ResourceDeletionStep_deletionOid_handlerKey_stage_key" ON "ResourceDeletionStep"("deletionOid", "handlerKey", "stage");

-- AddForeignKey
ALTER TABLE "ResourceDeletion" ADD CONSTRAINT "ResourceDeletion_parentDeletionOid_fkey" FOREIGN KEY ("parentDeletionOid") REFERENCES "ResourceDeletion"("oid") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ResourceDeletionStep" ADD CONSTRAINT "ResourceDeletionStep_deletionOid_fkey" FOREIGN KEY ("deletionOid") REFERENCES "ResourceDeletion"("oid") ON DELETE CASCADE ON UPDATE CASCADE;
