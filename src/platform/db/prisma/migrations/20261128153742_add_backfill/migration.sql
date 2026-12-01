-- CreateEnum
CREATE TYPE "BackfillStatus" AS ENUM ('pending', 'running', 'paused', 'settling', 'completed', 'completed_with_failures', 'cancelled');

-- CreateTable
CREATE TABLE "Backfill" (
    "key" TEXT NOT NULL,
    "status" "BackfillStatus" NOT NULL DEFAULT 'running',
    "pass" INTEGER NOT NULL DEFAULT 1,
    "cursor" TEXT,
    "scanDone" BOOLEAN NOT NULL DEFAULT false,
    "totalEstimate" BIGINT,
    "enqueuedCount" BIGINT NOT NULL DEFAULT 0,
    "processedCount" BIGINT NOT NULL DEFAULT 0,
    "skippedCount" BIGINT NOT NULL DEFAULT 0,
    "failedCount" BIGINT NOT NULL DEFAULT 0,
    "lastError" TEXT,
    "pendingAction" TEXT,
    "settleUntil" TIMESTAMP(3),
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastProgressAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Backfill_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "BackfillFailure" (
    "backfillKey" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "item" JSONB NOT NULL,
    "error" TEXT NOT NULL,
    "attempts" INTEGER NOT NULL,
    "failedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BackfillFailure_pkey" PRIMARY KEY ("backfillKey","itemId")
);

-- CreateIndex
CREATE INDEX "Backfill_status_lastProgressAt_idx" ON "Backfill"("status", "lastProgressAt");
