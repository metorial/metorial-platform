-- CreateEnum
CREATE TYPE "ProductAssistantProjectStatus" AS ENUM ('active', 'deleting');

-- CreateEnum
CREATE TYPE "ProductAssistantScopedFileArea" AS ENUM ('personal_memories', 'conversation_workspace', 'project_workspace', 'project_memories');

-- AlterTable
ALTER TABLE "ProductAssistantConversation" ADD COLUMN     "assistantProjectOid" BIGINT;

-- CreateTable
CREATE TABLE "ProductAssistantProject" (
    "oid" BIGSERIAL NOT NULL,
    "id" TEXT NOT NULL,
    "status" "ProductAssistantProjectStatus" NOT NULL DEFAULT 'active',
    "name" TEXT NOT NULL,
    "description" TEXT,
    "instructions" TEXT,
    "projectOid" BIGINT NOT NULL,
    "instanceOid" BIGINT NOT NULL,
    "createdByResourceActorOid" BIGINT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProductAssistantProject_pkey" PRIMARY KEY ("oid")
);

-- CreateTable
CREATE TABLE "ProductAssistantProjectFile" (
    "oid" BIGSERIAL NOT NULL,
    "id" TEXT NOT NULL,
    "kind" "ProductAssistantAttachmentKind" NOT NULL,
    "name" TEXT NOT NULL,
    "mediaType" TEXT NOT NULL,
    "byteSize" INTEGER NOT NULL,
    "sha256" TEXT NOT NULL,
    "assistantProjectOid" BIGINT NOT NULL,
    "fileOid" BIGINT NOT NULL,
    "createdByResourceActorOid" BIGINT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProductAssistantProjectFile_pkey" PRIMARY KEY ("oid")
);

-- CreateTable
CREATE TABLE "ProductAssistantProjectSkill" (
    "oid" BIGSERIAL NOT NULL,
    "id" TEXT NOT NULL,
    "assistantProjectOid" BIGINT NOT NULL,
    "skillOid" BIGINT NOT NULL,
    "attachedByResourceActorOid" BIGINT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProductAssistantProjectSkill_pkey" PRIMARY KEY ("oid")
);

-- CreateTable
CREATE TABLE "ProductAssistantScopedFile" (
    "oid" BIGSERIAL NOT NULL,
    "id" TEXT NOT NULL,
    "area" "ProductAssistantScopedFileArea" NOT NULL,
    "path" TEXT NOT NULL,
    "content" BYTEA NOT NULL,
    "byteSize" INTEGER NOT NULL,
    "sha256" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "scopeOid" BIGINT NOT NULL,
    "conversationOid" BIGINT,
    "assistantProjectOid" BIGINT,
    "resourceActorOid" BIGINT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProductAssistantScopedFile_pkey" PRIMARY KEY ("oid")
);

-- CreateIndex
CREATE UNIQUE INDEX "ProductAssistantProject_id_key" ON "ProductAssistantProject"("id");

-- CreateIndex
CREATE INDEX "ProductAssistantProject_createdByResourceActorOid_projectOi_idx" ON "ProductAssistantProject"("createdByResourceActorOid", "projectOid", "instanceOid");

-- CreateIndex
CREATE INDEX "ProductAssistantProject_projectOid_instanceOid_idx" ON "ProductAssistantProject"("projectOid", "instanceOid");

-- CreateIndex
CREATE UNIQUE INDEX "ProductAssistantProjectFile_id_key" ON "ProductAssistantProjectFile"("id");

-- CreateIndex
CREATE UNIQUE INDEX "ProductAssistantProjectFile_fileOid_key" ON "ProductAssistantProjectFile"("fileOid");

-- CreateIndex
CREATE INDEX "ProductAssistantProjectFile_createdByResourceActorOid_idx" ON "ProductAssistantProjectFile"("createdByResourceActorOid");

-- CreateIndex
CREATE UNIQUE INDEX "ProductAssistantProjectFile_assistantProjectOid_name_key" ON "ProductAssistantProjectFile"("assistantProjectOid", "name");

-- CreateIndex
CREATE UNIQUE INDEX "ProductAssistantProjectSkill_id_key" ON "ProductAssistantProjectSkill"("id");

-- CreateIndex
CREATE INDEX "ProductAssistantProjectSkill_skillOid_idx" ON "ProductAssistantProjectSkill"("skillOid");

-- CreateIndex
CREATE INDEX "ProductAssistantProjectSkill_attachedByResourceActorOid_idx" ON "ProductAssistantProjectSkill"("attachedByResourceActorOid");

-- CreateIndex
CREATE UNIQUE INDEX "ProductAssistantProjectSkill_assistantProjectOid_skillOid_key" ON "ProductAssistantProjectSkill"("assistantProjectOid", "skillOid");

-- CreateIndex
CREATE UNIQUE INDEX "ProductAssistantScopedFile_id_key" ON "ProductAssistantScopedFile"("id");

-- CreateIndex
CREATE INDEX "ProductAssistantScopedFile_conversationOid_idx" ON "ProductAssistantScopedFile"("conversationOid");

-- CreateIndex
CREATE INDEX "ProductAssistantScopedFile_assistantProjectOid_idx" ON "ProductAssistantScopedFile"("assistantProjectOid");

-- CreateIndex
CREATE INDEX "ProductAssistantScopedFile_resourceActorOid_idx" ON "ProductAssistantScopedFile"("resourceActorOid");

-- CreateIndex
CREATE UNIQUE INDEX "ProductAssistantScopedFile_area_scopeOid_path_key" ON "ProductAssistantScopedFile"("area", "scopeOid", "path");

-- CreateIndex
CREATE INDEX "ProductAssistantConversation_assistantProjectOid_idx" ON "ProductAssistantConversation"("assistantProjectOid");

-- AddForeignKey
ALTER TABLE "ProductAssistantConversation" ADD CONSTRAINT "ProductAssistantConversation_assistantProjectOid_fkey" FOREIGN KEY ("assistantProjectOid") REFERENCES "ProductAssistantProject"("oid") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductAssistantProject" ADD CONSTRAINT "ProductAssistantProject_projectOid_fkey" FOREIGN KEY ("projectOid") REFERENCES "Project"("oid") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductAssistantProject" ADD CONSTRAINT "ProductAssistantProject_instanceOid_fkey" FOREIGN KEY ("instanceOid") REFERENCES "Instance"("oid") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductAssistantProject" ADD CONSTRAINT "ProductAssistantProject_createdByResourceActorOid_fkey" FOREIGN KEY ("createdByResourceActorOid") REFERENCES "ResourceActor"("oid") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductAssistantProjectFile" ADD CONSTRAINT "ProductAssistantProjectFile_assistantProjectOid_fkey" FOREIGN KEY ("assistantProjectOid") REFERENCES "ProductAssistantProject"("oid") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductAssistantProjectFile" ADD CONSTRAINT "ProductAssistantProjectFile_fileOid_fkey" FOREIGN KEY ("fileOid") REFERENCES "File"("oid") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductAssistantProjectFile" ADD CONSTRAINT "ProductAssistantProjectFile_createdByResourceActorOid_fkey" FOREIGN KEY ("createdByResourceActorOid") REFERENCES "ResourceActor"("oid") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductAssistantProjectSkill" ADD CONSTRAINT "ProductAssistantProjectSkill_assistantProjectOid_fkey" FOREIGN KEY ("assistantProjectOid") REFERENCES "ProductAssistantProject"("oid") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductAssistantProjectSkill" ADD CONSTRAINT "ProductAssistantProjectSkill_skillOid_fkey" FOREIGN KEY ("skillOid") REFERENCES "Skill"("oid") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductAssistantProjectSkill" ADD CONSTRAINT "ProductAssistantProjectSkill_attachedByResourceActorOid_fkey" FOREIGN KEY ("attachedByResourceActorOid") REFERENCES "ResourceActor"("oid") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductAssistantScopedFile" ADD CONSTRAINT "ProductAssistantScopedFile_conversationOid_fkey" FOREIGN KEY ("conversationOid") REFERENCES "ProductAssistantConversation"("oid") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductAssistantScopedFile" ADD CONSTRAINT "ProductAssistantScopedFile_assistantProjectOid_fkey" FOREIGN KEY ("assistantProjectOid") REFERENCES "ProductAssistantProject"("oid") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductAssistantScopedFile" ADD CONSTRAINT "ProductAssistantScopedFile_resourceActorOid_fkey" FOREIGN KEY ("resourceActorOid") REFERENCES "ResourceActor"("oid") ON DELETE CASCADE ON UPDATE CASCADE;
