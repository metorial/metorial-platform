-- CreateEnum
CREATE TYPE "RemoteOAuthConnectionProfileSource" AS ENUM ('userinfo', 'id_token', 'access_token');

-- AlterTable
ALTER TABLE "RemoteOAuthConnectionProfile" ADD COLUMN     "imageUrl" TEXT,
ADD COLUMN     "source" "RemoteOAuthConnectionProfileSource" NOT NULL DEFAULT 'userinfo';
