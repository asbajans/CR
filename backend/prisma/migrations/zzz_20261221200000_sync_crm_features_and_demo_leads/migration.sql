-- Sync CRM features (WA QR, PBX, AI automation, Meta Hub client, AI Ads Manager) + DemoAccessLead
-- Idempotent migration: safe to run on existing CRDent databases. Does NOT alter Commission columns.

-- 1) Extend IntegrationType and MessagingChannelType enums safely
ALTER TYPE "IntegrationType" ADD VALUE IF NOT EXISTS 'WHATSAPP_QR';
ALTER TYPE "IntegrationType" ADD VALUE IF NOT EXISTS 'TWILIO_SMS';
ALTER TYPE "IntegrationType" ADD VALUE IF NOT EXISTS 'SMTP_EMAIL';
ALTER TYPE "IntegrationType" ADD VALUE IF NOT EXISTS 'PBX_ASTERISK';
ALTER TYPE "IntegrationType" ADD VALUE IF NOT EXISTS 'PBX_TWILIO';
ALTER TYPE "IntegrationType" ADD VALUE IF NOT EXISTS 'PBX_ZADARMA';
ALTER TYPE "IntegrationType" ADD VALUE IF NOT EXISTS 'AI_PROVIDER';
ALTER TYPE "IntegrationType" ADD VALUE IF NOT EXISTS 'OKLIVA_LICENSE';

ALTER TYPE "MessagingChannelType" ADD VALUE IF NOT EXISTS 'SMS';
ALTER TYPE "MessagingChannelType" ADD VALUE IF NOT EXISTS 'EMAIL';
ALTER TYPE "MessagingChannelType" ADD VALUE IF NOT EXISTS 'WEBCHAT';

-- 2) Create new enums for Messaging Provider, Session Status, and Telephony
DO $$ BEGIN
  CREATE TYPE "MessagingProvider" AS ENUM ('META_CLOUD', 'OKLIVA_META_HUB', 'WA_QR_BRIDGE', 'TWILIO_SMS', 'SMTP_EMAIL', 'CUSTOM_WEBHOOK');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

ALTER TYPE "MessagingProvider" ADD VALUE IF NOT EXISTS 'OKLIVA_META_HUB';

DO $$ BEGIN
  CREATE TYPE "ChannelSessionStatus" AS ENUM ('IDLE', 'QR_READY', 'CONNECTING', 'CONNECTED', 'DISCONNECTED', 'ERROR');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "CallDirection" AS ENUM ('INBOUND', 'OUTBOUND');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "CallStatus" AS ENUM ('RINGING', 'IN_PROGRESS', 'COMPLETED', 'MISSED', 'FAILED', 'VOICEMAIL');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- 3) Extend MessagingChannel with provider, QR session tracking & AI auto-reply
ALTER TABLE "MessagingChannel" ADD COLUMN IF NOT EXISTS "provider" "MessagingProvider" NOT NULL DEFAULT 'META_CLOUD';
ALTER TABLE "MessagingChannel" ADD COLUMN IF NOT EXISTS "sessionId" TEXT;
ALTER TABLE "MessagingChannel" ADD COLUMN IF NOT EXISTS "sessionStatus" "ChannelSessionStatus" NOT NULL DEFAULT 'IDLE';
ALTER TABLE "MessagingChannel" ADD COLUMN IF NOT EXISTS "lastConnectedAt" TIMESTAMP(3);
ALTER TABLE "MessagingChannel" ADD COLUMN IF NOT EXISTS "lastDisconnectedAt" TIMESTAMP(3);
ALTER TABLE "MessagingChannel" ADD COLUMN IF NOT EXISTS "lastSyncAt" TIMESTAMP(3);
ALTER TABLE "MessagingChannel" ADD COLUMN IF NOT EXISTS "qrCode" TEXT;
ALTER TABLE "MessagingChannel" ADD COLUMN IF NOT EXISTS "qrUpdatedAt" TIMESTAMP(3);
ALTER TABLE "MessagingChannel" ADD COLUMN IF NOT EXISTS "aiAutoReply" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "MessagingChannel" ADD COLUMN IF NOT EXISTS "aiPrompt" TEXT;
ALTER TABLE "MessagingChannel" ADD COLUMN IF NOT EXISTS "config" JSONB;

CREATE INDEX IF NOT EXISTS "MessagingChannel_provider_idx" ON "MessagingChannel"("provider");
CREATE INDEX IF NOT EXISTS "MessagingChannel_sessionId_idx" ON "MessagingChannel"("sessionId");

-- 4) Extend Conversation with AI auto-reply override, handoff & AI analytics
ALTER TABLE "Conversation" ADD COLUMN IF NOT EXISTS "aiAutoReply" BOOLEAN;
ALTER TABLE "Conversation" ADD COLUMN IF NOT EXISTS "aiPausedUntil" TIMESTAMP(3);
ALTER TABLE "Conversation" ADD COLUMN IF NOT EXISTS "needsHumanAttention" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Conversation" ADD COLUMN IF NOT EXISTS "aiHandoffReason" TEXT;
ALTER TABLE "Conversation" ADD COLUMN IF NOT EXISTS "aiSummary" TEXT;
ALTER TABLE "Conversation" ADD COLUMN IF NOT EXISTS "aiSentiment" TEXT;
ALTER TABLE "Conversation" ADD COLUMN IF NOT EXISTS "aiIntent" TEXT;
ALTER TABLE "Conversation" ADD COLUMN IF NOT EXISTS "aiScore" INTEGER;
ALTER TABLE "Conversation" ADD COLUMN IF NOT EXISTS "aiAnalyzedAt" TIMESTAMP(3);

-- 5) Extend Message with lossless outbox retry queue fields & AI marker
ALTER TABLE "Message" ADD COLUMN IF NOT EXISTS "retryCount" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Message" ADD COLUMN IF NOT EXISTS "nextRetryAt" TIMESTAMP(3);
ALTER TABLE "Message" ADD COLUMN IF NOT EXISTS "sentByAi" BOOLEAN NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS "Message_status_nextRetryAt_idx" ON "Message"("status", "nextRetryAt");

-- 6) Telephony / PBX CallLog with Transcription & AI Analysis
CREATE TABLE IF NOT EXISTS "CallLog" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "externalCallId" TEXT,
    "provider" TEXT NOT NULL DEFAULT 'ASTERISK',
    "direction" "CallDirection" NOT NULL DEFAULT 'INBOUND',
    "status" "CallStatus" NOT NULL DEFAULT 'RINGING',
    "fromNumber" TEXT NOT NULL,
    "toNumber" TEXT,
    "extension" TEXT,
    "routingMode" TEXT NOT NULL DEFAULT 'pbx',
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "answeredAt" TIMESTAMP(3),
    "endedAt" TIMESTAMP(3),
    "durationSec" INTEGER NOT NULL DEFAULT 0,
    "recordingUrl" TEXT,
    "transcriptText" TEXT,
    "transcriptSegments" JSONB,
    "transcriptStatus" TEXT NOT NULL DEFAULT 'NONE',
    "aiSummary" TEXT,
    "aiSentiment" TEXT,
    "aiIntent" TEXT,
    "aiScore" INTEGER,
    "aiSuggestedAction" TEXT,
    "aiAnalysis" JSONB,
    "aiAnalyzedAt" TIMESTAMP(3),
    "leadId" UUID,
    "patientId" UUID,
    "handledById" UUID,
    "notes" TEXT,
    "rawPayload" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "CallLog_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "CallLog_externalCallId_key" ON "CallLog"("externalCallId");
CREATE INDEX IF NOT EXISTS "CallLog_fromNumber_idx" ON "CallLog"("fromNumber");
CREATE INDEX IF NOT EXISTS "CallLog_status_idx" ON "CallLog"("status");
CREATE INDEX IF NOT EXISTS "CallLog_startedAt_idx" ON "CallLog"("startedAt");
CREATE INDEX IF NOT EXISTS "CallLog_leadId_idx" ON "CallLog"("leadId");
CREATE INDEX IF NOT EXISTS "CallLog_patientId_idx" ON "CallLog"("patientId");
CREATE INDEX IF NOT EXISTS "CallLog_handledById_idx" ON "CallLog"("handledById");

DO $$ BEGIN
  ALTER TABLE "CallLog" ADD CONSTRAINT "CallLog_leadId_fkey"
    FOREIGN KEY ("leadId") REFERENCES "Lead"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "CallLog" ADD CONSTRAINT "CallLog_patientId_fkey"
    FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "CallLog" ADD CONSTRAINT "CallLog_handledById_fkey"
    FOREIGN KEY ("handledById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- 7) Client License & Usage Metering tables
CREATE TABLE IF NOT EXISTS "LicenseConfig" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "productCode" TEXT NOT NULL DEFAULT 'CRDENT',
    "panelUrl" TEXT NOT NULL DEFAULT 'https://okliva.com.tr/panel',
    "apiBaseUrl" TEXT NOT NULL DEFAULT 'https://okliva.com.tr/api/v1',
    "clientKeyEnc" TEXT,
    "clientKeyHint" TEXT,
    "clientName" TEXT,
    "planCode" TEXT,
    "planName" TEXT,
    "status" TEXT NOT NULL DEFAULT 'UNCONFIGURED',
    "entitlements" JSONB,
    "quotas" JSONB,
    "usageSnapshot" JSONB,
    "validUntil" TIMESTAMP(3),
    "lastVerifiedAt" TIMESTAMP(3),
    "lastError" TEXT,
    "signatureValid" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "LicenseConfig_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "UsageMeterEvent" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "metric" TEXT NOT NULL,
    "quantity" DECIMAL(65,30) NOT NULL DEFAULT 1,
    "unit" TEXT NOT NULL DEFAULT 'count',
    "referenceType" TEXT,
    "referenceId" TEXT,
    "metadata" JSONB,
    "syncedToOkliva" BOOLEAN NOT NULL DEFAULT false,
    "syncedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "UsageMeterEvent_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "UsageMeterEvent_metric_createdAt_idx" ON "UsageMeterEvent"("metric", "createdAt");
CREATE INDEX IF NOT EXISTS "UsageMeterEvent_syncedToOkliva_createdAt_idx" ON "UsageMeterEvent"("syncedToOkliva", "createdAt");

-- 8) Clinic Automation Settings & AI Ads Recommendations
CREATE TABLE IF NOT EXISTS "ClinicAutomationSettings" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "key" TEXT NOT NULL DEFAULT 'default',
    "metaHubMode" TEXT NOT NULL DEFAULT 'LOCAL',
    "metaHubTestEventCode" TEXT,
    "aiDebounceSeconds" INTEGER NOT NULL DEFAULT 5,
    "aiTakeoverHours" INTEGER NOT NULL DEFAULT 4,
    "aiWorkingHoursStart" TEXT NOT NULL DEFAULT '09:00',
    "aiWorkingHoursEnd" TEXT NOT NULL DEFAULT '19:00',
    "aiAfterHoursPrompt" TEXT,
    "aiAdsMaxDailyBudget" DECIMAL(65,30) DEFAULT 5000,
    "aiAdsMaxBudgetStepPct" INTEGER NOT NULL DEFAULT 30,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ClinicAutomationSettings_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "ClinicAutomationSettings_key_key" ON "ClinicAutomationSettings"("key");

CREATE TABLE IF NOT EXISTS "AdRecommendation" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "campaignExternalId" TEXT,
    "adsetExternalId" TEXT,
    "adExternalId" TEXT,
    "entityType" TEXT NOT NULL DEFAULT 'campaign',
    "entityName" TEXT NOT NULL,
    "actionType" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "rationale" TEXT NOT NULL,
    "suggestedChanges" JSONB,
    "currentMetrics" JSONB,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "appliedById" UUID,
    "appliedAt" TIMESTAMP(3),
    "applyError" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AdRecommendation_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "AdRecommendation_status_createdAt_idx" ON "AdRecommendation"("status", "createdAt");
CREATE INDEX IF NOT EXISTS "AdRecommendation_campaignExternalId_idx" ON "AdRecommendation"("campaignExternalId");

-- 9) Demo Visitor Lead Capture Gate
CREATE TABLE IF NOT EXISTS "DemoAccessLead" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "clinicName" TEXT,
    "roleUsed" TEXT NOT NULL DEFAULT 'ADMIN',
    "demoEmail" TEXT,
    "ip" TEXT,
    "userAgent" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "DemoAccessLead_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "DemoAccessLead_createdAt_idx" ON "DemoAccessLead"("createdAt");
CREATE INDEX IF NOT EXISTS "DemoAccessLead_email_idx" ON "DemoAccessLead"("email");
