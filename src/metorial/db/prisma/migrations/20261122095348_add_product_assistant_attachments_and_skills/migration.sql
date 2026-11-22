-- CreateEnum
CREATE TYPE "ProductAssistantAttachmentKind" AS ENUM ('text', 'image');

-- CreateTable
CREATE TABLE "ProductAssistantConversationAttachment" (
    "oid" BIGSERIAL NOT NULL,
    "id" TEXT NOT NULL,
    "kind" "ProductAssistantAttachmentKind" NOT NULL,
    "name" TEXT NOT NULL,
    "mediaType" TEXT NOT NULL,
    "byteSize" INTEGER NOT NULL,
    "sha256" TEXT NOT NULL,
    "conversationOid" BIGINT NOT NULL,
    "fileOid" BIGINT NOT NULL,
    "createdByResourceActorOid" BIGINT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProductAssistantConversationAttachment_pkey" PRIMARY KEY ("oid")
);

-- CreateTable
CREATE TABLE "ProductAssistantConversationSkill" (
    "oid" BIGSERIAL NOT NULL,
    "id" TEXT NOT NULL,
    "conversationOid" BIGINT NOT NULL,
    "skillOid" BIGINT NOT NULL,
    "attachedByResourceActorOid" BIGINT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProductAssistantConversationSkill_pkey" PRIMARY KEY ("oid")
);

-- CreateIndex
CREATE UNIQUE INDEX "ProductAssistantConversationAttachment_id_key" ON "ProductAssistantConversationAttachment"("id");

-- CreateIndex
CREATE UNIQUE INDEX "ProductAssistantConversationAttachment_fileOid_key" ON "ProductAssistantConversationAttachment"("fileOid");

-- CreateIndex
CREATE INDEX "ProductAssistantConversationAttachment_conversationOid_idx" ON "ProductAssistantConversationAttachment"("conversationOid");

-- CreateIndex
CREATE INDEX "ProductAssistantConversationAttachment_createdByResourceAct_idx" ON "ProductAssistantConversationAttachment"("createdByResourceActorOid");

-- CreateIndex
CREATE UNIQUE INDEX "ProductAssistantConversationSkill_id_key" ON "ProductAssistantConversationSkill"("id");

-- CreateIndex
CREATE INDEX "ProductAssistantConversationSkill_skillOid_idx" ON "ProductAssistantConversationSkill"("skillOid");

-- CreateIndex
CREATE INDEX "ProductAssistantConversationSkill_attachedByResourceActorOi_idx" ON "ProductAssistantConversationSkill"("attachedByResourceActorOid");

-- CreateIndex
CREATE UNIQUE INDEX "ProductAssistantConversationSkill_conversationOid_skillOid_key" ON "ProductAssistantConversationSkill"("conversationOid", "skillOid");

-- AddForeignKey
ALTER TABLE "ProductAssistantConversationAttachment" ADD CONSTRAINT "ProductAssistantConversationAttachment_conversationOid_fkey" FOREIGN KEY ("conversationOid") REFERENCES "ProductAssistantConversation"("oid") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductAssistantConversationAttachment" ADD CONSTRAINT "ProductAssistantConversationAttachment_fileOid_fkey" FOREIGN KEY ("fileOid") REFERENCES "File"("oid") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductAssistantConversationAttachment" ADD CONSTRAINT "ProductAssistantConversationAttachment_createdByResourceAc_fkey" FOREIGN KEY ("createdByResourceActorOid") REFERENCES "ResourceActor"("oid") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductAssistantConversationSkill" ADD CONSTRAINT "ProductAssistantConversationSkill_conversationOid_fkey" FOREIGN KEY ("conversationOid") REFERENCES "ProductAssistantConversation"("oid") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductAssistantConversationSkill" ADD CONSTRAINT "ProductAssistantConversationSkill_skillOid_fkey" FOREIGN KEY ("skillOid") REFERENCES "Skill"("oid") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductAssistantConversationSkill" ADD CONSTRAINT "ProductAssistantConversationSkill_attachedByResourceActorO_fkey" FOREIGN KEY ("attachedByResourceActorOid") REFERENCES "ResourceActor"("oid") ON DELETE CASCADE ON UPDATE CASCADE;
