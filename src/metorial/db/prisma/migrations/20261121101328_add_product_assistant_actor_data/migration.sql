-- CreateEnum
CREATE TYPE "ProductAssistantWriteApproval" AS ENUM ('ask', 'allow_all');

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

-- CreateIndex
CREATE UNIQUE INDEX "ProductAssistantActorPreference_id_key" ON "ProductAssistantActorPreference"("id");

-- CreateIndex
CREATE INDEX "ProductAssistantActorPreference_resourceActorOid_idx" ON "ProductAssistantActorPreference"("resourceActorOid");

-- CreateIndex
CREATE UNIQUE INDEX "ProductAssistantActorPreference_assistantOid_resourceActorO_key" ON "ProductAssistantActorPreference"("assistantOid", "resourceActorOid");

-- AddForeignKey
ALTER TABLE "ProductAssistantActorPreference" ADD CONSTRAINT "ProductAssistantActorPreference_assistantOid_fkey" FOREIGN KEY ("assistantOid") REFERENCES "ProductAssistant"("oid") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductAssistantActorPreference" ADD CONSTRAINT "ProductAssistantActorPreference_resourceActorOid_fkey" FOREIGN KEY ("resourceActorOid") REFERENCES "ResourceActor"("oid") ON DELETE CASCADE ON UPDATE CASCADE;
