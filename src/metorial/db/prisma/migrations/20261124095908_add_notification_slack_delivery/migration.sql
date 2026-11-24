-- CreateEnum
CREATE TYPE "OrganizationNotificationSlackStatus" AS ENUM ('disabled', 'pending', 'sent', 'failed');

-- AlterTable
ALTER TABLE "OrganizationNotificationType" ADD COLUMN     "sendSlack" BOOLEAN NOT NULL DEFAULT true;

-- AlterTable
ALTER TABLE "OrganizationNotification" ADD COLUMN     "suppressSlack" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "OrganizationNotificationDestination" ADD COLUMN     "slackChannelId" TEXT,
ADD COLUMN     "slackError" TEXT,
ADD COLUMN     "slackMessageTs" TEXT,
ADD COLUMN     "slackSentAt" TIMESTAMP(3),
ADD COLUMN     "slackStatus" "OrganizationNotificationSlackStatus" NOT NULL DEFAULT 'disabled';

-- AlterTable
ALTER TABLE "OrganizationNotificationSetting" ADD COLUMN     "slackEnabled" BOOLEAN NOT NULL DEFAULT true;
