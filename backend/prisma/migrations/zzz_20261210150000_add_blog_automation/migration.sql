-- CreateEnum
CREATE TYPE "BlogTopicStatus" AS ENUM ('QUEUED', 'SCHEDULED', 'GENERATING', 'PUBLISHED', 'FAILED');

-- CreateTable
CREATE TABLE "BlogTopic" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "topic" TEXT NOT NULL,
    "keywords" TEXT NOT NULL DEFAULT '',
    "status" "BlogTopicStatus" NOT NULL DEFAULT 'QUEUED',
    "postId" UUID,
    "scheduledAt" TIMESTAMP(3),
    "publishedAt" TIMESTAMP(3),
    "error" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BlogTopic_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BlogAutomation" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "intervalDays" INTEGER NOT NULL DEFAULT 7,
    "nextRunAt" TIMESTAMP(3),
    "lastRunAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BlogAutomation_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "BlogTopic_status_createdAt_idx" ON "BlogTopic"("status", "createdAt");

-- CreateIndex
CREATE INDEX "BlogTopic_createdAt_idx" ON "BlogTopic"("createdAt");

-- AddForeignKey
ALTER TABLE "BlogTopic" ADD CONSTRAINT "BlogTopic_postId_fkey" FOREIGN KEY ("postId") REFERENCES "BlogPost"("id") ON DELETE SET NULL ON UPDATE CASCADE;
