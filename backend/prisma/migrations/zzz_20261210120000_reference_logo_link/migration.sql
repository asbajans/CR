-- Reference: logo + link is enough
ALTER TABLE "Reference" ALTER COLUMN "name" DROP NOT NULL;
ALTER TABLE "Reference" ALTER COLUMN "quote" DROP NOT NULL;
ALTER TABLE "Reference" ADD COLUMN "url" TEXT;
