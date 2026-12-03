-- CreateEnum
CREATE TYPE "ModelAccessDefault" AS ENUM ('allow', 'block');

-- CreateEnum
CREATE TYPE "ModelAccessTargetKind" AS ENUM ('lab', 'family', 'model', 'provider');

-- CreateEnum
CREATE TYPE "ModelAccessEffect" AS ENUM ('allow', 'block');

-- CreateTable
CREATE TABLE "ModelAccessPolicy" (
    "oid" BIGINT NOT NULL,
    "id" TEXT NOT NULL,
    "scope" "LimitScope" NOT NULL,
    "ownerKey" TEXT NOT NULL,
    "modelDefault" "ModelAccessDefault" NOT NULL DEFAULT 'allow',
    "providerDefault" "ModelAccessDefault" NOT NULL DEFAULT 'allow',
    "revision" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "instanceOid" BIGINT NOT NULL,
    "tokenOid" BIGINT,
    "consumerOid" BIGINT,

    CONSTRAINT "ModelAccessPolicy_pkey" PRIMARY KEY ("oid")
);

-- CreateTable
CREATE TABLE "ModelAccessRule" (
    "oid" BIGINT NOT NULL,
    "id" TEXT NOT NULL,
    "targetKind" "ModelAccessTargetKind" NOT NULL,
    "targetSlug" TEXT NOT NULL,
    "effect" "ModelAccessEffect" NOT NULL,
    "note" TEXT,
    "createdByRef" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "policyOid" BIGINT NOT NULL,
    "instanceOid" BIGINT NOT NULL,

    CONSTRAINT "ModelAccessRule_pkey" PRIMARY KEY ("oid")
);

-- CreateIndex
CREATE UNIQUE INDEX "ModelAccessPolicy_id_key" ON "ModelAccessPolicy"("id");

-- CreateIndex
CREATE UNIQUE INDEX "ModelAccessPolicy_ownerKey_key" ON "ModelAccessPolicy"("ownerKey");

-- CreateIndex
CREATE UNIQUE INDEX "ModelAccessPolicy_tokenOid_key" ON "ModelAccessPolicy"("tokenOid");

-- CreateIndex
CREATE UNIQUE INDEX "ModelAccessPolicy_consumerOid_key" ON "ModelAccessPolicy"("consumerOid");

-- CreateIndex
CREATE INDEX "ModelAccessPolicy_instanceOid_scope_idx" ON "ModelAccessPolicy"("instanceOid", "scope");

-- CreateIndex
CREATE UNIQUE INDEX "ModelAccessRule_id_key" ON "ModelAccessRule"("id");

-- CreateIndex
CREATE INDEX "ModelAccessRule_policyOid_oid_idx" ON "ModelAccessRule"("policyOid", "oid");

-- CreateIndex
CREATE INDEX "ModelAccessRule_instanceOid_oid_idx" ON "ModelAccessRule"("instanceOid", "oid");

-- CreateIndex
CREATE UNIQUE INDEX "ModelAccessRule_policyOid_targetKind_targetSlug_key" ON "ModelAccessRule"("policyOid", "targetKind", "targetSlug");

-- AddForeignKey
ALTER TABLE "ModelAccessPolicy" ADD CONSTRAINT "ModelAccessPolicy_instanceOid_fkey" FOREIGN KEY ("instanceOid") REFERENCES "Instance"("oid") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ModelAccessPolicy" ADD CONSTRAINT "ModelAccessPolicy_tokenOid_fkey" FOREIGN KEY ("tokenOid") REFERENCES "GatewayToken"("oid") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ModelAccessPolicy" ADD CONSTRAINT "ModelAccessPolicy_consumerOid_fkey" FOREIGN KEY ("consumerOid") REFERENCES "Consumer"("oid") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ModelAccessRule" ADD CONSTRAINT "ModelAccessRule_policyOid_fkey" FOREIGN KEY ("policyOid") REFERENCES "ModelAccessPolicy"("oid") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ModelAccessRule" ADD CONSTRAINT "ModelAccessRule_instanceOid_fkey" FOREIGN KEY ("instanceOid") REFERENCES "Instance"("oid") ON DELETE RESTRICT ON UPDATE CASCADE;
