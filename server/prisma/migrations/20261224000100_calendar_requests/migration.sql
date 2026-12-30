-- Keep historical YYYY-MM keys distinct from daily YYYY-MM-DD requests.
ALTER TABLE `CalendarIssue`
  CHANGE COLUMN `month` `requestDate` CHAR(10) NOT NULL,
  MODIFY COLUMN `document` LONGBLOB NULL;

-- Do not convert a monthly opt-in into permission for a higher frequency.
UPDATE `CalendarMailing` SET `enabled` = false;
UPDATE `EmailOutbox` SET `status` = 'cancelled', `errorMessage` = 'Monthly calendar discontinued'
WHERE `calendarIssueId` IS NOT NULL AND `status` IN ('scheduled', 'processing');
