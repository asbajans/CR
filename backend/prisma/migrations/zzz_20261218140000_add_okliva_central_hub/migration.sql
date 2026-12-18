-- Okliva Central Hub (AI Keys + Centralized Multi-Tenant WhatsApp QR Bridge)
ALTER TABLE "ClientLicense" ADD COLUMN IF NOT EXISTS "waInstanceName" TEXT;
ALTER TABLE "ClientLicense" ADD COLUMN IF NOT EXISTS "waSessionStatus" TEXT NOT NULL DEFAULT 'IDLE';
ALTER TABLE "ClientLicense" ADD COLUMN IF NOT EXISTS "waPhoneNumber" TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS "ClientLicense_waInstanceName_key" ON "ClientLicense"("waInstanceName");

CREATE TABLE IF NOT EXISTS "OklivaHubSettings" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "key" TEXT NOT NULL DEFAULT 'default',
    "aiProvider" TEXT NOT NULL DEFAULT 'openrouter',
    "aiModel" TEXT NOT NULL DEFAULT 'openai/gpt-4o-mini',
    "configEnc" JSONB,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "OklivaHubSettings_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "OklivaHubSettings_key_key" ON "OklivaHubSettings"("key");
