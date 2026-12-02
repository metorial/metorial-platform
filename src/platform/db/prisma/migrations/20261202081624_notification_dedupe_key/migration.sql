-- AlterTable
ALTER TABLE "OrganizationNotification" ADD COLUMN     "dedupeKey" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "OrganizationNotification_organizationOid_dedupeKey_key" ON "OrganizationNotification"("organizationOid", "dedupeKey");
