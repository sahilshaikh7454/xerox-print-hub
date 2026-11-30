-- Preserve all documents and historical metadata. Only retire pending conversion.
UPDATE "Upload" SET "status" = 'READY', "error" = NULL WHERE "storageKey" IS NOT NULL;
UPDATE "Job" SET "status" = 'DONE', "lease" = NULL, "lockedAt" = NULL WHERE "status" IN ('QUEUED', 'PROCESSING');
CREATE INDEX "Order_shopId_filesPurgedAt_createdAt_idx" ON "Order" ("shopId", "filesPurgedAt", "createdAt");
