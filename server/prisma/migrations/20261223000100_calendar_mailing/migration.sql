CREATE TABLE `CalendarMailing` (
  `firmId` VARCHAR(191) NOT NULL PRIMARY KEY,
  `enabled` BOOLEAN NOT NULL DEFAULT false,
  `rules` TEXT NOT NULL,
  `updatedBy` VARCHAR(191) NOT NULL,
  `updatedAt` DATETIME(3) NOT NULL,
  FOREIGN KEY (`firmId`) REFERENCES `Firm`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `CalendarIssue` (
  `id` VARCHAR(191) NOT NULL PRIMARY KEY,
  `firmId` VARCHAR(191) NOT NULL,
  `month` CHAR(7) NOT NULL,
  `document` LONGBLOB NOT NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE INDEX `CalendarIssue_firmId_month_key` (`firmId`,`month`),
  FOREIGN KEY (`firmId`) REFERENCES `CalendarMailing`(`firmId`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `EmailOutbox`
  ADD COLUMN `calendarIssueId` VARCHAR(191) NULL,
  ADD UNIQUE INDEX `EmailOutbox_calendarIssueId_toAddress_key` (`calendarIssueId`,`toAddress`),
  ADD FOREIGN KEY (`calendarIssueId`) REFERENCES `CalendarIssue`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
