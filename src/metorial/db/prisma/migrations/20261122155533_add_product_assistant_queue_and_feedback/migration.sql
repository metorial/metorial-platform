-- CreateEnum
CREATE TYPE "ProductAssistantMessageFeedbackRating" AS ENUM ('positive', 'negative');

-- CreateEnum
CREATE TYPE "ProductAssistantMessageFeedbackReason" AS ENUM ('incorrect', 'ignored_instructions', 'missed_context', 'too_long', 'too_slow');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "ProductAssistantMessageStatus" ADD VALUE 'failed';
ALTER TYPE "ProductAssistantMessageStatus" ADD VALUE 'cancelled';

-- CreateTable
CREATE TABLE "ProductAssistantQueuedMessage" (
    "oid" BIGSERIAL NOT NULL,
    "id" TEXT NOT NULL,
    "parts" JSONB NOT NULL,
    "context" JSONB,
    "access" JSONB,
    "position" INTEGER NOT NULL,
    "conversationOid" BIGINT NOT NULL,
    "resourceActorOid" BIGINT NOT NULL,
    "modelOid" BIGINT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProductAssistantQueuedMessage_pkey" PRIMARY KEY ("oid")
);

-- CreateTable
CREATE TABLE "ProductAssistantMessageFeedback" (
    "oid" BIGSERIAL NOT NULL,
    "id" TEXT NOT NULL,
    "rating" "ProductAssistantMessageFeedbackRating" NOT NULL,
    "reasons" "ProductAssistantMessageFeedbackReason"[],
    "comment" TEXT,
    "messageOid" BIGINT NOT NULL,
    "conversationOid" BIGINT NOT NULL,
    "resourceActorOid" BIGINT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProductAssistantMessageFeedback_pkey" PRIMARY KEY ("oid")
);

-- CreateIndex
CREATE UNIQUE INDEX "ProductAssistantQueuedMessage_id_key" ON "ProductAssistantQueuedMessage"("id");

-- CreateIndex
CREATE INDEX "ProductAssistantQueuedMessage_conversationOid_position_idx" ON "ProductAssistantQueuedMessage"("conversationOid", "position");

-- CreateIndex
CREATE INDEX "ProductAssistantQueuedMessage_resourceActorOid_idx" ON "ProductAssistantQueuedMessage"("resourceActorOid");

-- CreateIndex
CREATE UNIQUE INDEX "ProductAssistantMessageFeedback_id_key" ON "ProductAssistantMessageFeedback"("id");

-- CreateIndex
CREATE INDEX "ProductAssistantMessageFeedback_conversationOid_idx" ON "ProductAssistantMessageFeedback"("conversationOid");

-- CreateIndex
CREATE INDEX "ProductAssistantMessageFeedback_rating_createdAt_idx" ON "ProductAssistantMessageFeedback"("rating", "createdAt");

-- CreateIndex
CREATE INDEX "ProductAssistantMessageFeedback_createdAt_idx" ON "ProductAssistantMessageFeedback"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "ProductAssistantMessageFeedback_messageOid_resourceActorOid_key" ON "ProductAssistantMessageFeedback"("messageOid", "resourceActorOid");

-- AddForeignKey
ALTER TABLE "ProductAssistantQueuedMessage" ADD CONSTRAINT "ProductAssistantQueuedMessage_conversationOid_fkey" FOREIGN KEY ("conversationOid") REFERENCES "ProductAssistantConversation"("oid") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductAssistantQueuedMessage" ADD CONSTRAINT "ProductAssistantQueuedMessage_resourceActorOid_fkey" FOREIGN KEY ("resourceActorOid") REFERENCES "ResourceActor"("oid") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductAssistantQueuedMessage" ADD CONSTRAINT "ProductAssistantQueuedMessage_modelOid_fkey" FOREIGN KEY ("modelOid") REFERENCES "ProductAssistantModel"("oid") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductAssistantMessageFeedback" ADD CONSTRAINT "ProductAssistantMessageFeedback_messageOid_fkey" FOREIGN KEY ("messageOid") REFERENCES "ProductAssistantMessage"("oid") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductAssistantMessageFeedback" ADD CONSTRAINT "ProductAssistantMessageFeedback_conversationOid_fkey" FOREIGN KEY ("conversationOid") REFERENCES "ProductAssistantConversation"("oid") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductAssistantMessageFeedback" ADD CONSTRAINT "ProductAssistantMessageFeedback_resourceActorOid_fkey" FOREIGN KEY ("resourceActorOid") REFERENCES "ResourceActor"("oid") ON DELETE CASCADE ON UPDATE CASCADE;
