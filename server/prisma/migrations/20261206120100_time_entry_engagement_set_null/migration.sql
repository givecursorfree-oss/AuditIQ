-- MySQL rejects reusing the old name in the same ALTER TABLE statement.
ALTER TABLE `TimeEntry`
  DROP FOREIGN KEY `TimeEntry_engagementId_fkey`,
  ADD CONSTRAINT `TimeEntry_engagementId_set_null_fkey` FOREIGN KEY (`engagementId`)
    REFERENCES `Engagement`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
