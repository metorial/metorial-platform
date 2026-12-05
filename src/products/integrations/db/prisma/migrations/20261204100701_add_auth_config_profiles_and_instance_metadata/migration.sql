-- CreateEnum
CREATE TYPE "ProviderAuthConfigProfileStatus" AS ENUM ('pending', 'resolved', 'unsupported', 'failed');

-- CreateEnum
CREATE TYPE "ProviderAuthConfigProfileSource" AS ENUM ('slates', 'userinfo', 'id_token', 'access_token');

-- CreateEnum
CREATE TYPE "MagicMcpEndpointBackingMemberType" AS ENUM ('magic_mcp_server_backing', 'integration_instance_provider');

-- CreateEnum
CREATE TYPE "IntegrationInstancePurpose" AS ENUM ('standard', 'consumer_connection', 'service_account', 'magic_mcp_backing', 'adapter_backing');

-- CreateEnum
CREATE TYPE "IntegrationInstanceOrigin" AS ENUM ('dashboard', 'api', 'portal', 'magic_mcp', 'system');

-- AlterTable
ALTER TABLE "ProviderAuthConfig" ADD COLUMN     "profileEmail" TEXT,
ADD COLUMN     "profileImageUrl" TEXT,
ADD COLUMN     "profileName" TEXT,
ADD COLUMN     "profileSource" "ProviderAuthConfigProfileSource",
ADD COLUMN     "profileStatus" "ProviderAuthConfigProfileStatus",
ADD COLUMN     "profileUid" TEXT,
ADD COLUMN     "profileUpdatedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "IntegrationInstance" ADD COLUMN     "createdByActorOid" BIGINT,
ADD COLUMN     "lastUsedAt" TIMESTAMP(3),
ADD COLUMN     "origin" "IntegrationInstanceOrigin",
ADD COLUMN     "originPortalId" TEXT,
ADD COLUMN     "purpose" "IntegrationInstancePurpose" NOT NULL DEFAULT 'standard';

-- AlterTable
ALTER TABLE "IntegrationInstanceGroupProvider" ADD COLUMN     "preferredNameTemplate" TEXT;

-- AlterTable
ALTER TABLE "SessionTemplateProvider" ADD COLUMN     "preferredNameTemplate" TEXT;

-- CreateTable
CREATE TABLE "MagicMcpEndpointBackingMember" (
    "oid" BIGINT NOT NULL,
    "id" TEXT NOT NULL,
    "type" "MagicMcpEndpointBackingMemberType" NOT NULL,
    "toolFilters" JSONB,
    "nameTemplate" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "magicMcpEndpointBackingOid" BIGINT NOT NULL,
    "magicMcpServerBackingOid" BIGINT,
    "integrationInstanceProviderOid" BIGINT,

    CONSTRAINT "MagicMcpEndpointBackingMember_pkey" PRIMARY KEY ("oid")
);

-- CreateIndex
CREATE UNIQUE INDEX "MagicMcpEndpointBackingMember_id_key" ON "MagicMcpEndpointBackingMember"("id");

-- CreateIndex
CREATE INDEX "MagicMcpEndpointBackingMember_magicMcpEndpointBackingOid_idx" ON "MagicMcpEndpointBackingMember"("magicMcpEndpointBackingOid");

-- CreateIndex
CREATE INDEX "MagicMcpEndpointBackingMember_magicMcpServerBackingOid_idx" ON "MagicMcpEndpointBackingMember"("magicMcpServerBackingOid");

-- CreateIndex
CREATE INDEX "MagicMcpEndpointBackingMember_integrationInstanceProviderOi_idx" ON "MagicMcpEndpointBackingMember"("integrationInstanceProviderOid");

-- CreateIndex
CREATE INDEX "ProviderAuthConfig_providerOid_profileUid_idx" ON "ProviderAuthConfig"("providerOid", "profileUid");

-- CreateIndex
CREATE INDEX "ProviderAuthConfig_profileStatus_idx" ON "ProviderAuthConfig"("profileStatus");

-- CreateIndex
CREATE INDEX "IntegrationInstance_createdByActorOid_idx" ON "IntegrationInstance"("createdByActorOid");

-- CreateIndex
CREATE INDEX "IntegrationInstance_purpose_status_idx" ON "IntegrationInstance"("purpose", "status");

-- AddForeignKey
ALTER TABLE "MagicMcpEndpointBackingMember" ADD CONSTRAINT "MagicMcpEndpointBackingMember_magicMcpEndpointBackingOid_fkey" FOREIGN KEY ("magicMcpEndpointBackingOid") REFERENCES "MagicMcpEndpointBacking"("oid") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MagicMcpEndpointBackingMember" ADD CONSTRAINT "MagicMcpEndpointBackingMember_magicMcpServerBackingOid_fkey" FOREIGN KEY ("magicMcpServerBackingOid") REFERENCES "MagicMcpServerBacking"("oid") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MagicMcpEndpointBackingMember" ADD CONSTRAINT "MagicMcpEndpointBackingMember_integrationInstanceProviderO_fkey" FOREIGN KEY ("integrationInstanceProviderOid") REFERENCES "IntegrationInstanceProvider"("oid") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "IntegrationInstance" ADD CONSTRAINT "IntegrationInstance_createdByActorOid_fkey" FOREIGN KEY ("createdByActorOid") REFERENCES "IdentityActor"("oid") ON DELETE SET NULL ON UPDATE CASCADE;
