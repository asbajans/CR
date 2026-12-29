-- Idempotent migration: Multi-QR WhatsApp sessions per license, WhatsApp Cloud API category quotas
-- and default API channel selection, and MessagingChannel -> Staff assignments.

ALTER TABLE "MessagingChannel" ADD COLUMN IF NOT EXISTS "accessMode" TEXT NOT NULL DEFAULT 'ALL_STAFF';
CREATE INDEX IF NOT EXISTS "MessagingChannel_accessMode_idx" ON "MessagingChannel"("accessMode");

CREATE TABLE IF NOT EXISTS "MessagingChannelAssignment" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "channelId" UUID NOT NULL,
  "userId" UUID NOT NULL,
  "canReply" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "MessagingChannelAssignment_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "MessagingChannelAssignment_channelId_userId_key"
  ON "MessagingChannelAssignment"("channelId", "userId");
CREATE INDEX IF NOT EXISTS "MessagingChannelAssignment_channelId_idx" ON "MessagingChannelAssignment"("channelId");
CREATE INDEX IF NOT EXISTS "MessagingChannelAssignment_userId_idx" ON "MessagingChannelAssignment"("userId");

DO $$ BEGIN
  ALTER TABLE "MessagingChannelAssignment"
    ADD CONSTRAINT "MessagingChannelAssignment_channelId_fkey"
    FOREIGN KEY ("channelId") REFERENCES "MessagingChannel"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "MessagingChannelAssignment"
    ADD CONSTRAINT "MessagingChannelAssignment_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- WhatsApp API category tracking on outbound messages
ALTER TABLE "Message" ADD COLUMN IF NOT EXISTS "waCategory" TEXT;
CREATE INDEX IF NOT EXISTS "Message_channelType_waCategory_sentAt_idx"
  ON "Message"("channelType", "waCategory", "sentAt");

-- Multi-QR WhatsApp sessions per license on Okliva Hub
CREATE TABLE IF NOT EXISTS "ClientLicenseWaSession" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "licenseId" UUID NOT NULL,
  "slotKey" TEXT NOT NULL,
  "instanceName" TEXT NOT NULL,
  "label" TEXT,
  "phoneNumber" TEXT,
  "sessionStatus" TEXT NOT NULL DEFAULT 'IDLE',
  "lastConnectedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ClientLicenseWaSession_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "ClientLicenseWaSession_instanceName_key"
  ON "ClientLicenseWaSession"("instanceName");
CREATE UNIQUE INDEX IF NOT EXISTS "ClientLicenseWaSession_licenseId_slotKey_key"
  ON "ClientLicenseWaSession"("licenseId", "slotKey");
CREATE INDEX IF NOT EXISTS "ClientLicenseWaSession_licenseId_idx"
  ON "ClientLicenseWaSession"("licenseId");

DO $$ BEGIN
  ALTER TABLE "ClientLicenseWaSession"
    ADD CONSTRAINT "ClientLicenseWaSession_licenseId_fkey"
    FOREIGN KEY ("licenseId") REFERENCES "ClientLicense"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Default WhatsApp Cloud API channel & category quota settings
ALTER TABLE "ClinicAutomationSettings" ADD COLUMN IF NOT EXISTS "waDefaultApiChannelId" UUID;
ALTER TABLE "ClinicAutomationSettings" ADD COLUMN IF NOT EXISTS "waApiCategoriesConfig" JSONB;
