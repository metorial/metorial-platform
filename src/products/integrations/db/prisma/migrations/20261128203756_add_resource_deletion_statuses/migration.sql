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
