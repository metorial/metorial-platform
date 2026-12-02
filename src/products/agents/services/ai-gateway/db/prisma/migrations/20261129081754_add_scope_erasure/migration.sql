-- AlterTable
ALTER TABLE "Organization" ADD COLUMN     "erasingAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "Project" ADD COLUMN     "erasingAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "Instance" ADD COLUMN     "erasingAt" TIMESTAMP(3);
