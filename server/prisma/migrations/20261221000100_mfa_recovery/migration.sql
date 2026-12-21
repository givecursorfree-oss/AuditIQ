CREATE TABLE `MfaRecovery` (
  `userId` VARCHAR(191) NOT NULL,
  `codeHash` CHAR(64) NOT NULL,
  PRIMARY KEY (`userId`),
  CONSTRAINT `MfaRecovery_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
