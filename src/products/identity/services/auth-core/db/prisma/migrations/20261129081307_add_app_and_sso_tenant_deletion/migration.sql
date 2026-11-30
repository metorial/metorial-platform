-- CreateEnum
CREATE TYPE "AppStatus" AS ENUM ('active', 'deleted');

-- AlterTable
ALTER TABLE "App" ADD COLUMN     "deletedAt" TIMESTAMP(3),
ADD COLUMN     "purgeStartedAt" TIMESTAMP(3),
ADD COLUMN     "purgedAt" TIMESTAMP(3),
ADD COLUMN     "status" "AppStatus" NOT NULL DEFAULT 'active';

-- AlterTable
ALTER TABLE "SsoTenant" ADD COLUMN     "deletedAt" TIMESTAMP(3),
ADD COLUMN     "purgeStartedAt" TIMESTAMP(3);
