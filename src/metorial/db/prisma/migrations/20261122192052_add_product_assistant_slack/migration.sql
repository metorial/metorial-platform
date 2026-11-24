-- CreateEnum
CREATE TYPE "ProductAssistantConversationOrigin" AS ENUM ('dashboard', 'slack');

-- CreateEnum
CREATE TYPE "SlackInstallationStatus" AS ENUM ('active', 'disconnected', 'uninstalled', 'revoked');

-- CreateEnum
CREATE TYPE "SlackLinkStatus" AS ENUM ('active', 'revoked');

-- CreateEnum
CREATE TYPE "SlackLinkSurface" AS ENUM ('member', 'consumer');

-- CreateEnum
CREATE TYPE "ProductAssistantSlackConversationKind" AS ENUM ('dm_main', 'dm_thread', 'channel_thread');

-- CreateEnum
CREATE TYPE "ProductAssistantSlackMessageStatus" AS ENUM ('queued', 'running', 'waiting', 'completed', 'failed', 'cancelled');

-- CreateEnum
CREATE TYPE "ProductAssistantSlackReplyMode" AS ENUM ('placeholder', 'stream');

-- CreateEnum
CREATE TYPE "ProductAssistantSlackFileStatus" AS ENUM ('accepted', 'rejected');

-- AlterTable
ALTER TABLE "ProductAssistantConversation" ADD COLUMN     "origin" "ProductAssistantConversationOrigin" NOT NULL DEFAULT 'dashboard';

-- CreateTable
CREATE TABLE "SlackInstallation" (
    "oid" BIGSERIAL NOT NULL,
    "id" TEXT NOT NULL,
    "status" "SlackInstallationStatus" NOT NULL DEFAULT 'active',
    "slackTeamId" TEXT NOT NULL,
    "slackTeamName" TEXT NOT NULL,
    "slackEnterpriseId" TEXT,
    "slackAppId" TEXT NOT NULL,
    "slackBotUserId" TEXT NOT NULL,
    "slackBotId" TEXT,
    "scopes" TEXT[],
    "encryptedBotToken" TEXT NOT NULL,
    "organizationOid" BIGINT NOT NULL,
    "installedByMemberOid" BIGINT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "disconnectedAt" TIMESTAMP(3),

    CONSTRAINT "SlackInstallation_pkey" PRIMARY KEY ("oid")
);

-- CreateTable
CREATE TABLE "SlackLink" (
    "oid" BIGSERIAL NOT NULL,
    "id" TEXT NOT NULL,
    "status" "SlackLinkStatus" NOT NULL DEFAULT 'active',
    "surface" "SlackLinkSurface" NOT NULL,
    "slackTeamId" TEXT NOT NULL,
    "slackUserId" TEXT NOT NULL,
    "slackUserName" TEXT,
    "slackEmail" TEXT,
    "activeKey" TEXT,
    "installationOid" BIGINT NOT NULL,
    "organizationOid" BIGINT NOT NULL,
    "instanceOid" BIGINT NOT NULL,
    "resourceActorOid" BIGINT NOT NULL,
    "organizationMemberOid" BIGINT,
    "consumerProfileOid" BIGINT,
    "revokedReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastUsedAt" TIMESTAMP(3),
    "revokedAt" TIMESTAMP(3),

    CONSTRAINT "SlackLink_pkey" PRIMARY KEY ("oid")
);

-- CreateTable
CREATE TABLE "ProductAssistantSlackLinkSettings" (
    "oid" BIGSERIAL NOT NULL,
    "id" TEXT NOT NULL,
    "implicitFollowUps" BOOLEAN NOT NULL DEFAULT true,
    "implicitNoticeShown" BOOLEAN NOT NULL DEFAULT false,
    "disabledNoticeAt" TIMESTAMP(3),
    "linkOid" BIGINT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProductAssistantSlackLinkSettings_pkey" PRIMARY KEY ("oid")
);

-- CreateTable
CREATE TABLE "ProductAssistantSlackConversation" (
    "oid" BIGSERIAL NOT NULL,
    "id" TEXT NOT NULL,
    "kind" "ProductAssistantSlackConversationKind" NOT NULL,
    "slackTeamId" TEXT NOT NULL,
    "slackChannelId" TEXT NOT NULL,
    "slackThreadTs" TEXT,
    "slackUserId" TEXT NOT NULL,
    "activeKey" TEXT,
    "lastContextTs" TEXT,
    "actingLabelSent" BOOLEAN NOT NULL DEFAULT false,
    "linkOid" BIGINT NOT NULL,
    "conversationOid" BIGINT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastActivityAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProductAssistantSlackConversation_pkey" PRIMARY KEY ("oid")
);

-- CreateTable
CREATE TABLE "ProductAssistantSlackMessage" (
    "oid" BIGSERIAL NOT NULL,
    "id" TEXT NOT NULL,
    "status" "ProductAssistantSlackMessageStatus" NOT NULL,
    "slackTeamId" TEXT NOT NULL,
    "slackChannelId" TEXT NOT NULL,
    "slackTs" TEXT NOT NULL,
    "slackThreadTs" TEXT,
    "slackUserId" TEXT NOT NULL,
    "implicit" BOOLEAN NOT NULL DEFAULT false,
    "replyMode" "ProductAssistantSlackReplyMode" NOT NULL,
    "replyTs" TEXT,
    "replyCharacters" INTEGER NOT NULL DEFAULT 0,
    "replyStartedAt" TIMESTAMP(3),
    "statusMessageTs" TEXT,
    "reactionAddedAt" TIMESTAMP(3),
    "reactionTargetTs" TEXT,
    "slackConversationOid" BIGINT NOT NULL,
    "requestOid" BIGINT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProductAssistantSlackMessage_pkey" PRIMARY KEY ("oid")
);

-- CreateTable
CREATE TABLE "ProductAssistantSlackFile" (
    "oid" BIGSERIAL NOT NULL,
    "id" TEXT NOT NULL,
    "status" "ProductAssistantSlackFileStatus" NOT NULL,
    "slackTeamId" TEXT NOT NULL,
    "slackFileId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "rejectionReason" TEXT,
    "attachmentId" TEXT,
    "slackMessageOid" BIGINT NOT NULL,
    "fileOid" BIGINT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProductAssistantSlackFile_pkey" PRIMARY KEY ("oid")
);

-- CreateIndex
CREATE UNIQUE INDEX "SlackInstallation_id_key" ON "SlackInstallation"("id");

-- CreateIndex
CREATE INDEX "SlackInstallation_slackTeamId_status_idx" ON "SlackInstallation"("slackTeamId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "SlackInstallation_organizationOid_slackTeamId_key" ON "SlackInstallation"("organizationOid", "slackTeamId");

-- CreateIndex
CREATE UNIQUE INDEX "SlackLink_id_key" ON "SlackLink"("id");

-- CreateIndex
CREATE UNIQUE INDEX "SlackLink_activeKey_key" ON "SlackLink"("activeKey");

-- CreateIndex
CREATE INDEX "SlackLink_slackTeamId_slackUserId_status_idx" ON "SlackLink"("slackTeamId", "slackUserId", "status");

-- CreateIndex
CREATE INDEX "SlackLink_organizationOid_status_idx" ON "SlackLink"("organizationOid", "status");

-- CreateIndex
CREATE INDEX "SlackLink_resourceActorOid_idx" ON "SlackLink"("resourceActorOid");

-- CreateIndex
CREATE INDEX "SlackLink_organizationMemberOid_idx" ON "SlackLink"("organizationMemberOid");

-- CreateIndex
CREATE INDEX "SlackLink_consumerProfileOid_idx" ON "SlackLink"("consumerProfileOid");

-- CreateIndex
CREATE UNIQUE INDEX "ProductAssistantSlackLinkSettings_id_key" ON "ProductAssistantSlackLinkSettings"("id");

-- CreateIndex
CREATE UNIQUE INDEX "ProductAssistantSlackLinkSettings_linkOid_key" ON "ProductAssistantSlackLinkSettings"("linkOid");

-- CreateIndex
CREATE UNIQUE INDEX "ProductAssistantSlackConversation_id_key" ON "ProductAssistantSlackConversation"("id");

-- CreateIndex
CREATE UNIQUE INDEX "ProductAssistantSlackConversation_activeKey_key" ON "ProductAssistantSlackConversation"("activeKey");

-- CreateIndex
CREATE UNIQUE INDEX "ProductAssistantSlackConversation_conversationOid_key" ON "ProductAssistantSlackConversation"("conversationOid");

-- CreateIndex
CREATE INDEX "ProductAssistantSlackConversation_slackTeamId_slackChannelI_idx" ON "ProductAssistantSlackConversation"("slackTeamId", "slackChannelId", "slackThreadTs");

-- CreateIndex
CREATE INDEX "ProductAssistantSlackConversation_linkOid_idx" ON "ProductAssistantSlackConversation"("linkOid");

-- CreateIndex
CREATE UNIQUE INDEX "ProductAssistantSlackMessage_id_key" ON "ProductAssistantSlackMessage"("id");

-- CreateIndex
CREATE INDEX "ProductAssistantSlackMessage_slackConversationOid_status_idx" ON "ProductAssistantSlackMessage"("slackConversationOid", "status");

-- CreateIndex
CREATE INDEX "ProductAssistantSlackMessage_requestOid_idx" ON "ProductAssistantSlackMessage"("requestOid");

-- CreateIndex
CREATE INDEX "ProductAssistantSlackMessage_reactionAddedAt_idx" ON "ProductAssistantSlackMessage"("reactionAddedAt");

-- CreateIndex
CREATE UNIQUE INDEX "ProductAssistantSlackMessage_slackTeamId_slackChannelId_sla_key" ON "ProductAssistantSlackMessage"("slackTeamId", "slackChannelId", "slackTs");

-- CreateIndex
CREATE UNIQUE INDEX "ProductAssistantSlackFile_id_key" ON "ProductAssistantSlackFile"("id");

-- CreateIndex
CREATE INDEX "ProductAssistantSlackFile_fileOid_idx" ON "ProductAssistantSlackFile"("fileOid");

-- CreateIndex
CREATE UNIQUE INDEX "ProductAssistantSlackFile_slackMessageOid_slackFileId_key" ON "ProductAssistantSlackFile"("slackMessageOid", "slackFileId");

-- AddForeignKey
ALTER TABLE "SlackInstallation" ADD CONSTRAINT "SlackInstallation_organizationOid_fkey" FOREIGN KEY ("organizationOid") REFERENCES "Organization"("oid") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SlackInstallation" ADD CONSTRAINT "SlackInstallation_installedByMemberOid_fkey" FOREIGN KEY ("installedByMemberOid") REFERENCES "OrganizationMember"("oid") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SlackLink" ADD CONSTRAINT "SlackLink_installationOid_fkey" FOREIGN KEY ("installationOid") REFERENCES "SlackInstallation"("oid") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SlackLink" ADD CONSTRAINT "SlackLink_organizationOid_fkey" FOREIGN KEY ("organizationOid") REFERENCES "Organization"("oid") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SlackLink" ADD CONSTRAINT "SlackLink_instanceOid_fkey" FOREIGN KEY ("instanceOid") REFERENCES "Instance"("oid") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SlackLink" ADD CONSTRAINT "SlackLink_resourceActorOid_fkey" FOREIGN KEY ("resourceActorOid") REFERENCES "ResourceActor"("oid") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SlackLink" ADD CONSTRAINT "SlackLink_organizationMemberOid_fkey" FOREIGN KEY ("organizationMemberOid") REFERENCES "OrganizationMember"("oid") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SlackLink" ADD CONSTRAINT "SlackLink_consumerProfileOid_fkey" FOREIGN KEY ("consumerProfileOid") REFERENCES "ConsumerProfile"("oid") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductAssistantSlackLinkSettings" ADD CONSTRAINT "ProductAssistantSlackLinkSettings_linkOid_fkey" FOREIGN KEY ("linkOid") REFERENCES "SlackLink"("oid") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductAssistantSlackConversation" ADD CONSTRAINT "ProductAssistantSlackConversation_linkOid_fkey" FOREIGN KEY ("linkOid") REFERENCES "SlackLink"("oid") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductAssistantSlackConversation" ADD CONSTRAINT "ProductAssistantSlackConversation_conversationOid_fkey" FOREIGN KEY ("conversationOid") REFERENCES "ProductAssistantConversation"("oid") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductAssistantSlackMessage" ADD CONSTRAINT "ProductAssistantSlackMessage_slackConversationOid_fkey" FOREIGN KEY ("slackConversationOid") REFERENCES "ProductAssistantSlackConversation"("oid") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductAssistantSlackMessage" ADD CONSTRAINT "ProductAssistantSlackMessage_requestOid_fkey" FOREIGN KEY ("requestOid") REFERENCES "ProductAssistantRequest"("oid") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductAssistantSlackFile" ADD CONSTRAINT "ProductAssistantSlackFile_slackMessageOid_fkey" FOREIGN KEY ("slackMessageOid") REFERENCES "ProductAssistantSlackMessage"("oid") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductAssistantSlackFile" ADD CONSTRAINT "ProductAssistantSlackFile_fileOid_fkey" FOREIGN KEY ("fileOid") REFERENCES "File"("oid") ON DELETE CASCADE ON UPDATE CASCADE;
