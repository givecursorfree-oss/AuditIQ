ALTER TABLE `User` ADD COLUMN `googleSubject` VARCHAR(191) NULL, ADD UNIQUE INDEX `User_googleSubject_key` (`googleSubject`);
