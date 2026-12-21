-- Multi-asset support (multiple Facebook Pages and multiple Instagram accounts per clinic license)

ALTER TABLE "ClientMetaConnection" ADD COLUMN IF NOT EXISTS "selectedPageIds" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "ClientMetaConnection" ADD COLUMN IF NOT EXISTS "selectedIgAccountIds" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

UPDATE "ClientMetaConnection"
  SET "selectedPageIds" = ARRAY["pageId"]
  WHERE "pageId" IS NOT NULL AND cardinality("selectedPageIds") = 0;

UPDATE "ClientMetaConnection"
  SET "selectedIgAccountIds" = ARRAY["igAccountId"]
  WHERE "igAccountId" IS NOT NULL AND cardinality("selectedIgAccountIds") = 0;
