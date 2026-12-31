CREATE TABLE `GstWatch` (
  `operatorId` VARCHAR(191) PRIMARY KEY,
  `firmId` VARCHAR(191) NOT NULL,
  `clientId` VARCHAR(191) NOT NULL,
  `gstin` CHAR(15) NOT NULL,
  `generation` VARCHAR(191) NOT NULL,
  `state` VARCHAR(191) NOT NULL,
  `heartbeat` DATETIME(3) NULL,
  `nextAt` DATETIME(3) NULL,
  `lastAt` DATETIME(3) NULL,
  `result` VARCHAR(191) NULL,
  `updatedAt` DATETIME(3) NOT NULL
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
