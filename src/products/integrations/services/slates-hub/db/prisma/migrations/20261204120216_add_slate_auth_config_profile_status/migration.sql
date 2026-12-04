-- CreateEnum
CREATE TYPE "SlateAuthConfigProfileStatus" AS ENUM ('pending', 'resolved', 'unsupported', 'failed');

-- AlterEnum
ALTER TYPE "SlateAuthConfigEventType" ADD VALUE 'profile_updated';

-- AlterTable
ALTER TABLE "SlateAuthConfig" ADD COLUMN     "profileImageUrl" TEXT,
ADD COLUMN     "profileStatus" "SlateAuthConfigProfileStatus" NOT NULL DEFAULT 'pending';

-- Backfill
UPDATE "SlateAuthConfig"
SET "profileImageUrl" = "profile"->>'imageUrl'
WHERE "profile" IS NOT NULL AND jsonb_typeof("profile"->'imageUrl') = 'string';

UPDATE "SlateAuthConfig"
SET "profileStatus" = 'resolved'
WHERE "profileUid" IS NOT NULL OR "profile" IS NOT NULL;

UPDATE "SlateAuthConfig" c
SET "profileStatus" = 'unsupported'
FROM "SlateAuthMethod" m
WHERE c."authMethodOid" = m."oid"
  AND c."profileStatus" = 'pending'
  AND (m."spec"->'capabilities'->'getProfile'->'enabled') IS DISTINCT FROM 'true'::jsonb;
