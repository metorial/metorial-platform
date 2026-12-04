-- CreateEnum
CREATE TYPE "OrganizationTelemetryExportMode" AS ENUM ('legacy', 'telemetry_export');

-- AlterTable
ALTER TABLE "AuditLogStream" ADD COLUMN     "migratedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "Organization" ADD COLUMN     "telemetryExportMode" "OrganizationTelemetryExportMode" NOT NULL DEFAULT 'telemetry_export',
ADD COLUMN     "telemetryExportModeChangedAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "AuditLogExportCursor" (
    "organizationOid" BIGINT NOT NULL,
    "lastAuditLogOid" BIGINT,
    "revision" BIGINT NOT NULL DEFAULT 0,
    "processedRevision" BIGINT NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditLogExportCursor_pkey" PRIMARY KEY ("organizationOid")
);

-- AddForeignKey
ALTER TABLE "AuditLogExportCursor" ADD CONSTRAINT "AuditLogExportCursor_organizationOid_fkey" FOREIGN KEY ("organizationOid") REFERENCES "Organization"("oid") ON DELETE CASCADE ON UPDATE CASCADE;

-- Organizations that already stream audit logs stay on the legacy system until migrated
UPDATE "Organization" SET "telemetryExportMode" = 'legacy' WHERE "oid" IN (SELECT DISTINCT "organizationOid" FROM "AuditLogStream");
