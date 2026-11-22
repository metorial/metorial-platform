-- CreateEnum
CREATE TYPE "ProductAssistantWriteApproval" AS ENUM ('ask', 'allow_all');

-- CreateEnum
CREATE TYPE "ProductAssistantActorFileArea" AS ENUM ('workspace', 'memories');

-- AlterTable
ALTER TABLE "ProductAssistantConversation" ADD COLUMN     "writeApprovalGrant" "ProductAssistantWriteApproval";

-- CreateTable
CREATE TABLE "ProductAssistantActorPreference" (
    "oid" BIGSERIAL NOT NULL,
    "id" TEXT NOT NULL,
    "writeApproval" "ProductAssistantWriteApproval" NOT NULL DEFAULT 'ask',
    "assistantOid" BIGINT NOT NULL,
    "resourceActorOid" BIGINT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProductAssistantActorPreference_pkey" PRIMARY KEY ("oid")
);

-- CreateTable
CREATE TABLE "ProductAssistantActorFile" (
    "oid" BIGSERIAL NOT NULL,
    "id" TEXT NOT NULL,
    "area" "ProductAssistantActorFileArea" NOT NULL,
    "path" TEXT NOT NULL,
    "content" BYTEA NOT NULL,
    "byteSize" INTEGER NOT NULL,
    "sha256" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "assistantOid" BIGINT NOT NULL,
    "resourceActorOid" BIGINT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProductAssistantActorFile_pkey" PRIMARY KEY ("oid")
);

-- CreateIndex
CREATE UNIQUE INDEX "ProductAssistantActorPreference_id_key" ON "ProductAssistantActorPreference"("id");

-- CreateIndex
CREATE INDEX "ProductAssistantActorPreference_resourceActorOid_idx" ON "ProductAssistantActorPreference"("resourceActorOid");

-- CreateIndex
CREATE UNIQUE INDEX "ProductAssistantActorPreference_assistantOid_resourceActorO_key" ON "ProductAssistantActorPreference"("assistantOid", "resourceActorOid");

-- CreateIndex
CREATE UNIQUE INDEX "ProductAssistantActorFile_id_key" ON "ProductAssistantActorFile"("id");

-- CreateIndex
CREATE INDEX "ProductAssistantActorFile_resourceActorOid_idx" ON "ProductAssistantActorFile"("resourceActorOid");

-- CreateIndex
CREATE UNIQUE INDEX "ProductAssistantActorFile_assistantOid_resourceActorOid_are_key" ON "ProductAssistantActorFile"("assistantOid", "resourceActorOid", "area", "path");

-- AddForeignKey
ALTER TABLE "ProductAssistantActorPreference" ADD CONSTRAINT "ProductAssistantActorPreference_assistantOid_fkey" FOREIGN KEY ("assistantOid") REFERENCES "ProductAssistant"("oid") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductAssistantActorPreference" ADD CONSTRAINT "ProductAssistantActorPreference_resourceActorOid_fkey" FOREIGN KEY ("resourceActorOid") REFERENCES "ResourceActor"("oid") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductAssistantActorFile" ADD CONSTRAINT "ProductAssistantActorFile_assistantOid_fkey" FOREIGN KEY ("assistantOid") REFERENCES "ProductAssistant"("oid") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductAssistantActorFile" ADD CONSTRAINT "ProductAssistantActorFile_resourceActorOid_fkey" FOREIGN KEY ("resourceActorOid") REFERENCES "ResourceActor"("oid") ON DELETE CASCADE ON UPDATE CASCADE;
