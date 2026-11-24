-- CreateTable
CREATE TABLE "SlackInstallationRoute" (
    "id" TEXT NOT NULL,
    "slackTeamId" TEXT NOT NULL,
    "slackEnterpriseId" TEXT,
    "organizationId" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL,
    "ownerOid" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SlackInstallationRoute_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SlackUserLink" (
    "id" TEXT NOT NULL,
    "slackTeamId" TEXT NOT NULL,
    "slackUserId" TEXT NOT NULL,
    "surface" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "organizationName" TEXT NOT NULL,
    "instanceId" TEXT NOT NULL,
    "instanceName" TEXT NOT NULL,
    "actorName" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL,
    "implicitFollowUps" BOOLEAN NOT NULL DEFAULT true,
    "ownerOid" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SlackUserLink_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SlackUserScope" (
    "slackTeamId" TEXT NOT NULL,
    "slackUserId" TEXT NOT NULL,
    "linkId" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SlackUserScope_pkey" PRIMARY KEY ("slackTeamId","slackUserId")
);

-- CreateTable
CREATE TABLE "SlackAgentThread" (
    "key" TEXT NOT NULL,
    "slackTeamId" TEXT NOT NULL,
    "slackChannelId" TEXT NOT NULL,
    "slackThreadTs" TEXT NOT NULL,
    "followUpsUntil" TIMESTAMP(3),
    "titleSet" BOOLEAN NOT NULL DEFAULT false,
    "closed" BOOLEAN NOT NULL DEFAULT false,
    "appliedStatus" TEXT,
    "implicitWindowStartedAt" TIMESTAMP(3),
    "implicitWindowChecks" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastAgentActivityAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SlackAgentThread_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "SlackAgentThreadCellStatus" (
    "threadKey" TEXT NOT NULL,
    "ownerOid" INTEGER NOT NULL,
    "status" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SlackAgentThreadCellStatus_pkey" PRIMARY KEY ("threadKey","ownerOid")
);

-- CreateIndex
CREATE INDEX "SlackInstallationRoute_slackTeamId_active_idx" ON "SlackInstallationRoute"("slackTeamId", "active");

-- CreateIndex
CREATE INDEX "SlackUserLink_slackTeamId_slackUserId_active_idx" ON "SlackUserLink"("slackTeamId", "slackUserId", "active");

-- AddForeignKey
ALTER TABLE "SlackInstallationRoute" ADD CONSTRAINT "SlackInstallationRoute_ownerOid_fkey" FOREIGN KEY ("ownerOid") REFERENCES "Cell"("oid") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SlackUserLink" ADD CONSTRAINT "SlackUserLink_ownerOid_fkey" FOREIGN KEY ("ownerOid") REFERENCES "Cell"("oid") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SlackAgentThreadCellStatus" ADD CONSTRAINT "SlackAgentThreadCellStatus_threadKey_fkey" FOREIGN KEY ("threadKey") REFERENCES "SlackAgentThread"("key") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SlackAgentThreadCellStatus" ADD CONSTRAINT "SlackAgentThreadCellStatus_ownerOid_fkey" FOREIGN KEY ("ownerOid") REFERENCES "Cell"("oid") ON DELETE CASCADE ON UPDATE CASCADE;
