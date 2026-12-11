ALTER TABLE "Notification" ADD COLUMN "relatedLeadId" TEXT;
CREATE INDEX "Notification_relatedLeadId_idx" ON "Notification"("relatedLeadId");
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_relatedLeadId_fkey" FOREIGN KEY ("relatedLeadId") REFERENCES "Lead"("id") ON DELETE SET NULL ON UPDATE CASCADE;
