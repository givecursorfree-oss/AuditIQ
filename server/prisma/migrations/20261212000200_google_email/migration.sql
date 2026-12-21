ALTER TABLE `User` ADD COLUMN `googleEmail` VARCHAR(191) NULL;
UPDATE `User` SET googleEmail = email WHERE googleSubject IS NOT NULL;
