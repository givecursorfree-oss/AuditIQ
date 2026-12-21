ALTER TABLE `Role` ADD COLUMN `firmId` VARCHAR(191) NULL;
CREATE INDEX `Role_firmId_idx` ON `Role`(`firmId`);
ALTER TABLE `Role` ADD CONSTRAINT `Role_firmId_fkey` FOREIGN KEY (`firmId`) REFERENCES `Firm`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE `FirmRoleSettings` (
  `firmId` VARCHAR(191) NOT NULL,
  `roleId` VARCHAR(191) NOT NULL,
  `description` VARCHAR(191) NULL,
  `isActive` BOOLEAN NULL,
  `permissionIds` JSON NULL,
  PRIMARY KEY (`firmId`, `roleId`),
  INDEX `FirmRoleSettings_roleId_idx` (`roleId`),
  CONSTRAINT `FirmRoleSettings_firmId_fkey` FOREIGN KEY (`firmId`) REFERENCES `Firm`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `FirmRoleSettings_roleId_fkey` FOREIGN KEY (`roleId`) REFERENCES `Role`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- Claim legacy custom roles only when all assigned users belong to the same firm.
UPDATE `Role` r
JOIN (
  SELECT `roleId`, MIN(`firmId`) AS firmId
  FROM `User`
  WHERE `roleId` IS NOT NULL
  GROUP BY `roleId`
  HAVING COUNT(DISTINCT `firmId`) = 1 AND COUNT(`firmId`) = COUNT(*)
) assigned ON assigned.roleId = r.id
SET r.firmId = assigned.firmId
WHERE NOT r.isSystem
  AND r.name NOT IN ('Staff', 'Intern', 'Manager', 'HR', 'Accounts', 'Partner', 'Admin', 'Client');
