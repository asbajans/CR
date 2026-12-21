-- Okliva Centralized Meta Hub (Multi-Tenant WhatsApp Cloud, Instagram DM, Messenger, Lead Ads, CAPI & Ads)

CREATE TABLE IF NOT EXISTS "ClientMetaConnection" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "licenseId" UUID NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'DISCONNECTED',
    "metaUserId" TEXT,
    "metaUserName" TEXT,
    "pageId" TEXT,
    "pageName" TEXT,
    "igAccountId" TEXT,
    "igUsername" TEXT,
    "wabaId" TEXT,
    "phoneNumberId" TEXT,
    "displayPhoneNumber" TEXT,
    "adAccountId" TEXT,
    "adAccountName" TEXT,
    "pixelId" TEXT,
    "pixelName" TEXT,
    "scopes" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    "tokensEnc" JSONB,
    "availableAssets" JSONB,
    "subscriptions" JSONB,
    "tokenExpiresAt" TIMESTAMP(3),
    "lastWebhookAt" TIMESTAMP(3),
    "lastError" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ClientMetaConnection_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "ClientMetaConnection_licenseId_key" ON "ClientMetaConnection"("licenseId");
CREATE INDEX IF NOT EXISTS "ClientMetaConnection_status_idx" ON "ClientMetaConnection"("status");
CREATE INDEX IF NOT EXISTS "ClientMetaConnection_pageId_idx" ON "ClientMetaConnection"("pageId");
CREATE INDEX IF NOT EXISTS "ClientMetaConnection_igAccountId_idx" ON "ClientMetaConnection"("igAccountId");
CREATE INDEX IF NOT EXISTS "ClientMetaConnection_wabaId_idx" ON "ClientMetaConnection"("wabaId");
CREATE INDEX IF NOT EXISTS "ClientMetaConnection_phoneNumberId_idx" ON "ClientMetaConnection"("phoneNumberId");

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'ClientMetaConnection_licenseId_fkey'
    ) THEN
        ALTER TABLE "ClientMetaConnection"
            ADD CONSTRAINT "ClientMetaConnection_licenseId_fkey"
            FOREIGN KEY ("licenseId") REFERENCES "ClientLicense"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
END $$;

CREATE TABLE IF NOT EXISTS "ClientMetaWebhookDelivery" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "licenseId" UUID NOT NULL,
    "objectType" TEXT NOT NULL,
    "assetId" TEXT,
    "targetUrl" TEXT,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "httpStatus" INTEGER,
    "error" TEXT,
    "payload" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ClientMetaWebhookDelivery_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "ClientMetaWebhookDelivery_licenseId_createdAt_idx" ON "ClientMetaWebhookDelivery"("licenseId", "createdAt");
CREATE INDEX IF NOT EXISTS "ClientMetaWebhookDelivery_status_idx" ON "ClientMetaWebhookDelivery"("status");

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'ClientMetaWebhookDelivery_licenseId_fkey'
    ) THEN
        ALTER TABLE "ClientMetaWebhookDelivery"
            ADD CONSTRAINT "ClientMetaWebhookDelivery_licenseId_fkey"
            FOREIGN KEY ("licenseId") REFERENCES "ClientLicense"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
END $$;
