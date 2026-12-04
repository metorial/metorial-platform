-- CreateEnum
CREATE TYPE "ConsumerConnectionStatus" AS ENUM ('active', 'archived');

-- CreateEnum
CREATE TYPE "ConsumerConnectionAccountType" AS ENUM ('personal', 'service_account');

-- CreateEnum
CREATE TYPE "ConsumerConnectionAccountStatus" AS ENUM ('active', 'needs_reauth', 'archived');

-- CreateEnum
CREATE TYPE "ConsumerConnectionAccountSourceStatus" AS ENUM ('current', 'superseded', 'archived');

-- CreateEnum
CREATE TYPE "ProviderTemplateServiceAccountStatus" AS ENUM ('active', 'archived');

-- CreateEnum
CREATE TYPE "ProviderTemplateServiceAccountAvailability" AS ENUM ('everyone', 'granted');

-- CreateEnum
CREATE TYPE "MagicMcpEndpointMemberType" AS ENUM ('magic_mcp_server', 'connection_account');

-- AlterTable
ALTER TABLE "ProviderTemplate" ADD COLUMN     "allowPersonalConnections" BOOLEAN NOT NULL DEFAULT true;

-- CreateTable
CREATE TABLE "ConsumerConnection" (
    "oid" BIGSERIAL NOT NULL,
    "id" TEXT NOT NULL,
    "status" "ConsumerConnectionStatus" NOT NULL,
    "instanceOid" BIGINT NOT NULL,
    "consumerOid" BIGINT NOT NULL,
    "consumerProfileOid" BIGINT NOT NULL,
    "providerTemplateOid" BIGINT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "archivedAt" TIMESTAMP(3),

    CONSTRAINT "ConsumerConnection_pkey" PRIMARY KEY ("oid")
);

-- CreateTable
CREATE TABLE "ConsumerConnectionAccount" (
    "oid" BIGSERIAL NOT NULL,
    "id" TEXT NOT NULL,
    "type" "ConsumerConnectionAccountType" NOT NULL,
    "status" "ConsumerConnectionAccountStatus" NOT NULL,
    "subspaceIntegrationProviderId" TEXT NOT NULL,
    "currentSubspaceIntegrationInstanceProviderId" TEXT,
    "label" TEXT,
    "profileUid" TEXT,
    "profileEmail" TEXT,
    "profileName" TEXT,
    "profileImageUrl" TEXT,
    "isProfilePending" BOOLEAN NOT NULL DEFAULT false,
    "lastUsedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "archivedAt" TIMESTAMP(3),
    "connectionOid" BIGINT NOT NULL,
    "serviceAccountOid" BIGINT,

    CONSTRAINT "ConsumerConnectionAccount_pkey" PRIMARY KEY ("oid")
);

-- CreateTable
CREATE TABLE "ConsumerConnectionAccountSource" (
    "oid" BIGSERIAL NOT NULL,
    "id" TEXT NOT NULL,
    "status" "ConsumerConnectionAccountSourceStatus" NOT NULL,
    "subspaceIntegrationInstanceId" TEXT NOT NULL,
    "subspaceIntegrationInstanceProviderId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "supersededAt" TIMESTAMP(3),
    "accountOid" BIGINT NOT NULL,

    CONSTRAINT "ConsumerConnectionAccountSource_pkey" PRIMARY KEY ("oid")
);

-- CreateTable
CREATE TABLE "ProviderTemplateServiceAccount" (
    "oid" BIGSERIAL NOT NULL,
    "id" TEXT NOT NULL,
    "status" "ProviderTemplateServiceAccountStatus" NOT NULL,
    "subspaceIntegrationInstanceId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "availability" "ProviderTemplateServiceAccountAvailability" NOT NULL,
    "isDefault" BOOLEAN NOT NULL DEFAULT false,
    "legacyMagicMcpServerId" TEXT,
    "instanceOid" BIGINT NOT NULL,
    "providerTemplateOid" BIGINT NOT NULL,
    "createdByActorOid" BIGINT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "archivedAt" TIMESTAMP(3),

    CONSTRAINT "ProviderTemplateServiceAccount_pkey" PRIMARY KEY ("oid")
);

-- CreateTable
CREATE TABLE "ProviderTemplateServiceAccountGrant" (
    "oid" BIGSERIAL NOT NULL,
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "serviceAccountOid" BIGINT NOT NULL,
    "consumerGroupOid" BIGINT NOT NULL,
    "consumerProfileOid" BIGINT,

    CONSTRAINT "ProviderTemplateServiceAccountGrant_pkey" PRIMARY KEY ("oid")
);

-- CreateTable
CREATE TABLE "MagicMcpEndpointMember" (
    "oid" BIGSERIAL NOT NULL,
    "id" TEXT NOT NULL,
    "type" "MagicMcpEndpointMemberType" NOT NULL,
    "toolFilters" JSONB,
    "legacyEndpointServerId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "magicMcpEndpointOid" BIGINT NOT NULL,
    "magicMcpServerOid" BIGINT,
    "connectionAccountOid" BIGINT,

    CONSTRAINT "MagicMcpEndpointMember_pkey" PRIMARY KEY ("oid")
);

-- CreateIndex
CREATE UNIQUE INDEX "ConsumerConnection_id_key" ON "ConsumerConnection"("id");

-- CreateIndex
CREATE INDEX "ConsumerConnection_instanceOid_status_idx" ON "ConsumerConnection"("instanceOid", "status");

-- CreateIndex
CREATE INDEX "ConsumerConnection_providerTemplateOid_status_idx" ON "ConsumerConnection"("providerTemplateOid", "status");

-- CreateIndex
CREATE INDEX "ConsumerConnection_consumerOid_idx" ON "ConsumerConnection"("consumerOid");

-- CreateIndex
CREATE UNIQUE INDEX "ConsumerConnection_consumerProfileOid_providerTemplateOid_key" ON "ConsumerConnection"("consumerProfileOid", "providerTemplateOid");

-- CreateIndex
CREATE UNIQUE INDEX "ConsumerConnectionAccount_id_key" ON "ConsumerConnectionAccount"("id");

-- CreateIndex
CREATE INDEX "ConsumerConnectionAccount_connectionOid_status_idx" ON "ConsumerConnectionAccount"("connectionOid", "status");

-- CreateIndex
CREATE INDEX "ConsumerConnectionAccount_currentSubspaceIntegrationInstanc_idx" ON "ConsumerConnectionAccount"("currentSubspaceIntegrationInstanceProviderId");

-- CreateIndex
CREATE INDEX "ConsumerConnectionAccount_serviceAccountOid_status_idx" ON "ConsumerConnectionAccount"("serviceAccountOid", "status");

-- CreateIndex
CREATE UNIQUE INDEX "consumer_connection_account_profile_key" ON "ConsumerConnectionAccount"("connectionOid", "subspaceIntegrationProviderId", "profileUid");

-- CreateIndex
CREATE UNIQUE INDEX "consumer_connection_account_service_account_key" ON "ConsumerConnectionAccount"("connectionOid", "subspaceIntegrationProviderId", "serviceAccountOid");

-- CreateIndex
CREATE UNIQUE INDEX "ConsumerConnectionAccountSource_id_key" ON "ConsumerConnectionAccountSource"("id");

-- CreateIndex
CREATE UNIQUE INDEX "ConsumerConnectionAccountSource_subspaceIntegrationInstance_key" ON "ConsumerConnectionAccountSource"("subspaceIntegrationInstanceProviderId");

-- CreateIndex
CREATE INDEX "ConsumerConnectionAccountSource_accountOid_status_idx" ON "ConsumerConnectionAccountSource"("accountOid", "status");

-- CreateIndex
CREATE INDEX "ConsumerConnectionAccountSource_subspaceIntegrationInstance_idx" ON "ConsumerConnectionAccountSource"("subspaceIntegrationInstanceId");

-- CreateIndex
CREATE UNIQUE INDEX "ProviderTemplateServiceAccount_id_key" ON "ProviderTemplateServiceAccount"("id");

-- CreateIndex
CREATE UNIQUE INDEX "ProviderTemplateServiceAccount_legacyMagicMcpServerId_key" ON "ProviderTemplateServiceAccount"("legacyMagicMcpServerId");

-- CreateIndex
CREATE INDEX "ProviderTemplateServiceAccount_providerTemplateOid_status_idx" ON "ProviderTemplateServiceAccount"("providerTemplateOid", "status");

-- CreateIndex
CREATE INDEX "ProviderTemplateServiceAccount_instanceOid_status_idx" ON "ProviderTemplateServiceAccount"("instanceOid", "status");

-- CreateIndex
CREATE INDEX "ProviderTemplateServiceAccount_subspaceIntegrationInstanceI_idx" ON "ProviderTemplateServiceAccount"("subspaceIntegrationInstanceId");

-- CreateIndex
CREATE UNIQUE INDEX "ProviderTemplateServiceAccountGrant_id_key" ON "ProviderTemplateServiceAccountGrant"("id");

-- CreateIndex
CREATE INDEX "ProviderTemplateServiceAccountGrant_consumerGroupOid_idx" ON "ProviderTemplateServiceAccountGrant"("consumerGroupOid");

-- CreateIndex
CREATE INDEX "ProviderTemplateServiceAccountGrant_consumerProfileOid_idx" ON "ProviderTemplateServiceAccountGrant"("consumerProfileOid");

-- CreateIndex
CREATE UNIQUE INDEX "ProviderTemplateServiceAccountGrant_serviceAccountOid_consu_key" ON "ProviderTemplateServiceAccountGrant"("serviceAccountOid", "consumerGroupOid");

-- CreateIndex
CREATE UNIQUE INDEX "MagicMcpEndpointMember_id_key" ON "MagicMcpEndpointMember"("id");

-- CreateIndex
CREATE UNIQUE INDEX "MagicMcpEndpointMember_legacyEndpointServerId_key" ON "MagicMcpEndpointMember"("legacyEndpointServerId");

-- CreateIndex
CREATE INDEX "MagicMcpEndpointMember_magicMcpServerOid_idx" ON "MagicMcpEndpointMember"("magicMcpServerOid");

-- CreateIndex
CREATE INDEX "MagicMcpEndpointMember_connectionAccountOid_idx" ON "MagicMcpEndpointMember"("connectionAccountOid");

-- CreateIndex
CREATE UNIQUE INDEX "MagicMcpEndpointMember_magicMcpEndpointOid_magicMcpServerOi_key" ON "MagicMcpEndpointMember"("magicMcpEndpointOid", "magicMcpServerOid");

-- CreateIndex
CREATE UNIQUE INDEX "MagicMcpEndpointMember_magicMcpEndpointOid_connectionAccoun_key" ON "MagicMcpEndpointMember"("magicMcpEndpointOid", "connectionAccountOid");

-- AddForeignKey
ALTER TABLE "ConsumerConnection" ADD CONSTRAINT "ConsumerConnection_instanceOid_fkey" FOREIGN KEY ("instanceOid") REFERENCES "Instance"("oid") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ConsumerConnection" ADD CONSTRAINT "ConsumerConnection_consumerOid_fkey" FOREIGN KEY ("consumerOid") REFERENCES "Consumer"("oid") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ConsumerConnection" ADD CONSTRAINT "ConsumerConnection_consumerProfileOid_fkey" FOREIGN KEY ("consumerProfileOid") REFERENCES "ConsumerProfile"("oid") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ConsumerConnection" ADD CONSTRAINT "ConsumerConnection_providerTemplateOid_fkey" FOREIGN KEY ("providerTemplateOid") REFERENCES "ProviderTemplate"("oid") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ConsumerConnectionAccount" ADD CONSTRAINT "ConsumerConnectionAccount_connectionOid_fkey" FOREIGN KEY ("connectionOid") REFERENCES "ConsumerConnection"("oid") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ConsumerConnectionAccount" ADD CONSTRAINT "ConsumerConnectionAccount_serviceAccountOid_fkey" FOREIGN KEY ("serviceAccountOid") REFERENCES "ProviderTemplateServiceAccount"("oid") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ConsumerConnectionAccountSource" ADD CONSTRAINT "ConsumerConnectionAccountSource_accountOid_fkey" FOREIGN KEY ("accountOid") REFERENCES "ConsumerConnectionAccount"("oid") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProviderTemplateServiceAccount" ADD CONSTRAINT "ProviderTemplateServiceAccount_instanceOid_fkey" FOREIGN KEY ("instanceOid") REFERENCES "Instance"("oid") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProviderTemplateServiceAccount" ADD CONSTRAINT "ProviderTemplateServiceAccount_providerTemplateOid_fkey" FOREIGN KEY ("providerTemplateOid") REFERENCES "ProviderTemplate"("oid") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProviderTemplateServiceAccount" ADD CONSTRAINT "ProviderTemplateServiceAccount_createdByActorOid_fkey" FOREIGN KEY ("createdByActorOid") REFERENCES "OrganizationActor"("oid") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProviderTemplateServiceAccountGrant" ADD CONSTRAINT "ProviderTemplateServiceAccountGrant_serviceAccountOid_fkey" FOREIGN KEY ("serviceAccountOid") REFERENCES "ProviderTemplateServiceAccount"("oid") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProviderTemplateServiceAccountGrant" ADD CONSTRAINT "ProviderTemplateServiceAccountGrant_consumerGroupOid_fkey" FOREIGN KEY ("consumerGroupOid") REFERENCES "ConsumerGroup"("oid") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProviderTemplateServiceAccountGrant" ADD CONSTRAINT "ProviderTemplateServiceAccountGrant_consumerProfileOid_fkey" FOREIGN KEY ("consumerProfileOid") REFERENCES "ConsumerProfile"("oid") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MagicMcpEndpointMember" ADD CONSTRAINT "MagicMcpEndpointMember_magicMcpEndpointOid_fkey" FOREIGN KEY ("magicMcpEndpointOid") REFERENCES "MagicMcpEndpoint"("oid") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MagicMcpEndpointMember" ADD CONSTRAINT "MagicMcpEndpointMember_magicMcpServerOid_fkey" FOREIGN KEY ("magicMcpServerOid") REFERENCES "MagicMcpServer"("oid") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MagicMcpEndpointMember" ADD CONSTRAINT "MagicMcpEndpointMember_connectionAccountOid_fkey" FOREIGN KEY ("connectionAccountOid") REFERENCES "ConsumerConnectionAccount"("oid") ON DELETE CASCADE ON UPDATE CASCADE;
