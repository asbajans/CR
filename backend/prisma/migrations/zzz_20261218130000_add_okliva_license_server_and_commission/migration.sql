-- 1) Ensure Commission table exists (fixes backup failure)
CREATE TABLE IF NOT EXISTS "Commission" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "userId" UUID NOT NULL,
    "type" TEXT NOT NULL,
    "periodStart" TIMESTAMP(3) NOT NULL,
    "periodEnd" TIMESTAMP(3) NOT NULL,
    "totalAmount" DECIMAL(65,30) NOT NULL,
    "commissionRate" DECIMAL(65,30) NOT NULL,
    "calculatedAmount" DECIMAL(65,30) NOT NULL,
    "status" TEXT NOT NULL,
    "calculatedAt" TIMESTAMP(3),
    "paidAt" TIMESTAMP(3),
    "paymentReference" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "doctorPatientId" UUID,
    "salesPatientId" UUID,
    "callcenterLeadId" UUID,
    "bankoInvoiceId" UUID,
    CONSTRAINT "Commission_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "Commission_userId_idx" ON "Commission"("userId");
CREATE INDEX IF NOT EXISTS "Commission_type_idx" ON "Commission"("type");
CREATE INDEX IF NOT EXISTS "Commission_status_idx" ON "Commission"("status");
CREATE INDEX IF NOT EXISTS "Commission_periodStart_periodEnd_idx" ON "Commission"("periodStart", "periodEnd");

DO $$ BEGIN
  ALTER TABLE "Commission" ADD CONSTRAINT "Commission_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "Commission" ADD CONSTRAINT "Commission_doctorPatientId_fkey"
    FOREIGN KEY ("doctorPatientId") REFERENCES "Patient"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "Commission" ADD CONSTRAINT "Commission_salesPatientId_fkey"
    FOREIGN KEY ("salesPatientId") REFERENCES "Patient"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "Commission" ADD CONSTRAINT "Commission_callcenterLeadId_fkey"
    FOREIGN KEY ("callcenterLeadId") REFERENCES "Lead"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "Commission" ADD CONSTRAINT "Commission_bankoInvoiceId_fkey"
    FOREIGN KEY ("bankoInvoiceId") REFERENCES "Invoice"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- 2) Okliva Central License Server tables for CRDent customer deployments
CREATE TABLE IF NOT EXISTS "ClientLicense" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "clientKey" TEXT NOT NULL,
    "productCode" TEXT NOT NULL DEFAULT 'CRDENT',
    "clientName" TEXT NOT NULL,
    "contactEmail" TEXT,
    "contactPhone" TEXT,
    "instanceUrl" TEXT,
    "lastInstanceUrl" TEXT,
    "planCode" TEXT NOT NULL DEFAULT 'PRO_AI_PBX',
    "planName" TEXT NOT NULL DEFAULT 'CRDent Pro AI + Santral',
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "entitlements" JSONB,
    "quotas" JSONB,
    "validUntil" TIMESTAMP(3),
    "lastHeartbeatAt" TIMESTAMP(3),
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ClientLicense_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "ClientLicense_clientKey_key" ON "ClientLicense"("clientKey");
CREATE INDEX IF NOT EXISTS "ClientLicense_status_idx" ON "ClientLicense"("status");
CREATE INDEX IF NOT EXISTS "ClientLicense_productCode_idx" ON "ClientLicense"("productCode");
CREATE INDEX IF NOT EXISTS "ClientLicense_createdAt_idx" ON "ClientLicense"("createdAt");

CREATE TABLE IF NOT EXISTS "ClientLicenseUsage" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "licenseId" UUID NOT NULL,
    "externalEventId" TEXT,
    "metric" TEXT NOT NULL,
    "quantity" DECIMAL(65,30) NOT NULL DEFAULT 1,
    "unit" TEXT NOT NULL DEFAULT 'count',
    "referenceType" TEXT,
    "referenceId" TEXT,
    "metadata" JSONB,
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ClientLicenseUsage_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "ClientLicenseUsage_externalEventId_key" ON "ClientLicenseUsage"("externalEventId");
CREATE INDEX IF NOT EXISTS "ClientLicenseUsage_licenseId_metric_recordedAt_idx" ON "ClientLicenseUsage"("licenseId", "metric", "recordedAt");
CREATE INDEX IF NOT EXISTS "ClientLicenseUsage_recordedAt_idx" ON "ClientLicenseUsage"("recordedAt");

DO $$ BEGIN
  ALTER TABLE "ClientLicenseUsage" ADD CONSTRAINT "ClientLicenseUsage_licenseId_fkey"
    FOREIGN KEY ("licenseId") REFERENCES "ClientLicense"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
