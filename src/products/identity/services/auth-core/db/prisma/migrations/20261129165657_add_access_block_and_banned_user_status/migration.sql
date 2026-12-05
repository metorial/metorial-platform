-- CreateEnum
CREATE TYPE "AccessBlockKind" AS ENUM ('email', 'domain');

-- AlterEnum
ALTER TYPE "UserStatus" ADD VALUE 'banned';

-- CreateTable
CREATE TABLE "AccessBlock" (
    "oid" BIGINT NOT NULL,
    "id" TEXT NOT NULL,
    "kind" "AccessBlockKind" NOT NULL,
    "value" TEXT NOT NULL,
    "banRef" TEXT NOT NULL,
    "appOid" BIGINT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AccessBlock_pkey" PRIMARY KEY ("oid")
);

-- CreateIndex
CREATE UNIQUE INDEX "AccessBlock_id_key" ON "AccessBlock"("id");

-- CreateIndex
CREATE INDEX "AccessBlock_appOid_kind_value_idx" ON "AccessBlock"("appOid", "kind", "value");

-- CreateIndex
CREATE INDEX "AccessBlock_banRef_idx" ON "AccessBlock"("banRef");

-- CreateIndex
CREATE UNIQUE INDEX "AccessBlock_appOid_kind_value_banRef_key" ON "AccessBlock"("appOid", "kind", "value", "banRef");

-- AddForeignKey
ALTER TABLE "AccessBlock" ADD CONSTRAINT "AccessBlock_appOid_fkey" FOREIGN KEY ("appOid") REFERENCES "App"("oid") ON DELETE SET NULL ON UPDATE CASCADE;
