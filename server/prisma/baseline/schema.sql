-- CreateTable
CREATE TABLE `Role` (
    `id` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `description` VARCHAR(191) NULL,
    `isSystem` BOOLEAN NOT NULL DEFAULT false,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `Role_name_key`(`name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Permission` (
    `id` VARCHAR(191) NOT NULL,
    `module` VARCHAR(191) NOT NULL,
    `action` VARCHAR(191) NOT NULL,
    `description` VARCHAR(191) NULL,

    UNIQUE INDEX `Permission_module_action_key`(`module`, `action`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `RolePermission` (
    `id` VARCHAR(191) NOT NULL,
    `roleId` VARCHAR(191) NOT NULL,
    `permissionId` VARCHAR(191) NOT NULL,

    INDEX `RolePermission_permissionId_idx`(`permissionId`),
    UNIQUE INDEX `RolePermission_roleId_permissionId_key`(`roleId`, `permissionId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `User` (
    `id` VARCHAR(191) NOT NULL,
    `email` VARCHAR(191) NOT NULL,
    `passwordHash` VARCHAR(191) NOT NULL,
    `firstName` VARCHAR(191) NOT NULL,
    `lastName` VARCHAR(191) NOT NULL,
    `initials` VARCHAR(191) NOT NULL,
    `role` VARCHAR(191) NOT NULL DEFAULT 'Staff',
    `phone` VARCHAR(191) NULL,
    `designation` VARCHAR(191) NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `presenceStatus` VARCHAR(191) NOT NULL DEFAULT 'online',
    `presenceUpdatedAt` DATETIME(3) NULL,
    `notifyStageChanges` BOOLEAN NOT NULL DEFAULT true,
    `notifyDocumentRequests` BOOLEAN NOT NULL DEFAULT true,
    `notifyInvoices` BOOLEAN NOT NULL DEFAULT true,
    `notifyDailyDigest` BOOLEAN NOT NULL DEFAULT true,
    `lastDigestSentAt` DATETIME(3) NULL,
    `twoFactorEnabled` BOOLEAN NOT NULL DEFAULT false,
    `totpSecret` TEXT NULL,
    `refreshToken` TEXT NULL,
    `refreshTokenHash` VARCHAR(191) NULL,
    `sessionStartedAt` DATETIME(3) NULL,
    `failedLoginCount` INTEGER NOT NULL DEFAULT 0,
    `lockedUntil` DATETIME(3) NULL,
    `passwordResetTokenHash` VARCHAR(191) NULL,
    `passwordResetExpires` DATETIME(3) NULL,
    `emailVerified` BOOLEAN NOT NULL DEFAULT false,
    `emailVerificationToken` VARCHAR(191) NULL,
    `emailVerificationExpires` DATETIME(3) NULL,
    `mustChangePassword` BOOLEAN NOT NULL DEFAULT false,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    `roleId` VARCHAR(191) NULL,
    `hierarchyLevelId` VARCHAR(191) NULL,
    `reportsToId` VARCHAR(191) NULL,
    `firmId` VARCHAR(191) NULL,

    UNIQUE INDEX `User_email_key`(`email`),
    UNIQUE INDEX `User_refreshTokenHash_key`(`refreshTokenHash`),
    UNIQUE INDEX `User_passwordResetTokenHash_key`(`passwordResetTokenHash`),
    UNIQUE INDEX `User_emailVerificationToken_key`(`emailVerificationToken`),
    INDEX `User_firmId_idx`(`firmId`),
    INDEX `User_roleId_idx`(`roleId`),
    INDEX `User_role_idx`(`role`),
    INDEX `User_reportsToId_idx`(`reportsToId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Firm` (
    `id` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `registrationNo` VARCHAR(191) NULL,
    `pan` VARCHAR(191) NULL,
    `gstin` VARCHAR(191) NULL,
    `address` VARCHAR(191) NULL,
    `city` VARCHAR(191) NULL,
    `state` VARCHAR(191) NULL,
    `pincode` VARCHAR(191) NULL,
    `phone` VARCHAR(191) NULL,
    `email` VARCHAR(191) NULL,
    `website` VARCHAR(191) NULL,
    `expenseSubmissionWindowDays` INTEGER NOT NULL DEFAULT 3,
    `bioDeviationMinutes` INTEGER NOT NULL DEFAULT 30,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Client` (
    `id` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `legalName` VARCHAR(191) NULL,
    `cin` VARCHAR(191) NULL,
    `pan` VARCHAR(191) NULL,
    `gstin` VARCHAR(191) NULL,
    `category` VARCHAR(191) NULL,
    `industry` VARCHAR(191) NULL,
    `address` VARCHAR(191) NULL,
    `city` VARCHAR(191) NULL,
    `state` VARCHAR(191) NULL,
    `contactName` VARCHAR(191) NULL,
    `contactEmail` VARCHAR(191) NULL,
    `contactPhone` VARCHAR(191) NULL,
    `turnover` VARCHAR(191) NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `status` VARCHAR(191) NOT NULL DEFAULT 'Prospect',
    `conflictOfInterest` BOOLEAN NOT NULL DEFAULT false,
    `conflictNotes` TEXT NULL,
    `conflictCheckedById` VARCHAR(191) NULL,
    `conflictCheckedAt` DATETIME(3) NULL,
    `onboardedAt` DATETIME(3) NULL,
    `folderPath` VARCHAR(191) NULL,
    `recurringAutomationDisabled` BOOLEAN NOT NULL DEFAULT false,
    `recordSource` VARCHAR(191) NOT NULL DEFAULT 'UNKNOWN',
    `createdById` VARCHAR(191) NULL,
    `importedById` VARCHAR(191) NULL,
    `importedAt` DATETIME(3) NULL,
    `archivedAt` DATETIME(3) NULL,
    `archivedById` VARCHAR(191) NULL,
    `restoredAt` DATETIME(3) NULL,
    `restoredById` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    `firmId` VARCHAR(191) NOT NULL,
    `gstNoticeLastImportAt` DATETIME(3) NULL,
    `gstNoticeDataComplete` BOOLEAN NOT NULL DEFAULT false,

    INDEX `Client_firmId_idx`(`firmId`),
    INDEX `Client_status_idx`(`status`),
    INDEX `Client_recordSource_idx`(`recordSource`),
    INDEX `Client_archivedAt_idx`(`archivedAt`),
    INDEX `Client_createdById_idx`(`createdById`),
    INDEX `Client_importedById_idx`(`importedById`),
    INDEX `Client_archivedById_idx`(`archivedById`),
    INDEX `Client_restoredById_idx`(`restoredById`),
    INDEX `Client_gstin_idx`(`gstin`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Engagement` (
    `id` VARCHAR(191) NOT NULL,
    `title` VARCHAR(191) NOT NULL,
    `type` VARCHAR(191) NOT NULL,
    `financialYear` VARCHAR(191) NOT NULL,
    `status` VARCHAR(191) NOT NULL DEFAULT 'Planning',
    `progress` INTEGER NOT NULL DEFAULT 0,
    `scope` TEXT NULL,
    `scopeIncluded` TEXT NULL,
    `scopeExcluded` TEXT NULL,
    `startDate` DATETIME(3) NULL,
    `deadline` DATETIME(3) NULL,
    `billingType` VARCHAR(191) NULL,
    `billingAmount` DOUBLE NULL,
    `notes` TEXT NULL,
    `workflowDomain` VARCHAR(191) NULL,
    `serviceCode` VARCHAR(191) NULL,
    `currentStage` VARCHAR(191) NOT NULL DEFAULT 'Data Pending',
    `udin` VARCHAR(191) NULL,
    `filedAt` DATETIME(3) NULL,
    `filingReferenceNo` VARCHAR(191) NULL,
    `filingAcknowledgmentNo` VARCHAR(191) NULL,
    `filingAckPath` VARCHAR(191) NULL,
    `archivedAt` DATETIME(3) NULL,
    `elGenerated` BOOLEAN NOT NULL DEFAULT false,
    `elSignedAt` DATETIME(3) NULL,
    `elSignedById` VARCHAR(191) NULL,
    `elStoragePath` VARCHAR(191) NULL,
    `letterStatus` VARCHAR(191) NOT NULL DEFAULT 'not_required',
    `requestStatus` VARCHAR(191) NULL,
    `isRecurring` BOOLEAN NOT NULL DEFAULT false,
    `recurringFrequency` VARCHAR(191) NULL,
    `period` VARCHAR(191) NULL,
    `parentEngagementId` VARCHAR(191) NULL,
    `clientRequestId` VARCHAR(191) NULL,
    `partnerInChargeId` VARCHAR(191) NULL,
    `managerId` VARCHAR(191) NULL,
    `articleAssistantId` VARCHAR(191) NULL,
    `teamLastChangedById` VARCHAR(191) NULL,
    `teamLastChangedAt` DATETIME(3) NULL,
    `recordSource` VARCHAR(191) NOT NULL DEFAULT 'UNKNOWN',
    `createdById` VARCHAR(191) NULL,
    `importedById` VARCHAR(191) NULL,
    `importedAt` DATETIME(3) NULL,
    `archivedById` VARCHAR(191) NULL,
    `restoredAt` DATETIME(3) NULL,
    `restoredById` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    `clientId` VARCHAR(191) NOT NULL,
    `firmId` VARCHAR(191) NOT NULL,

    INDEX `Engagement_clientId_idx`(`clientId`),
    INDEX `Engagement_firmId_idx`(`firmId`),
    INDEX `Engagement_status_idx`(`status`),
    INDEX `Engagement_currentStage_idx`(`currentStage`),
    INDEX `Engagement_workflowDomain_idx`(`workflowDomain`),
    INDEX `Engagement_serviceCode_idx`(`serviceCode`),
    INDEX `Engagement_partnerInChargeId_idx`(`partnerInChargeId`),
    INDEX `Engagement_managerId_idx`(`managerId`),
    INDEX `Engagement_articleAssistantId_idx`(`articleAssistantId`),
    INDEX `Engagement_letterStatus_idx`(`letterStatus`),
    INDEX `Engagement_requestStatus_idx`(`requestStatus`),
    INDEX `Engagement_parentEngagementId_idx`(`parentEngagementId`),
    INDEX `Engagement_clientRequestId_idx`(`clientRequestId`),
    INDEX `Engagement_teamLastChangedById_idx`(`teamLastChangedById`),
    INDEX `Engagement_recordSource_idx`(`recordSource`),
    INDEX `Engagement_createdById_idx`(`createdById`),
    INDEX `Engagement_importedById_idx`(`importedById`),
    INDEX `Engagement_archivedById_idx`(`archivedById`),
    INDEX `Engagement_restoredById_idx`(`restoredById`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `EngagementDriveFolder` (
    `id` VARCHAR(191) NOT NULL,
    `engagementId` VARCHAR(191) NOT NULL,
    `linkKind` VARCHAR(191) NOT NULL DEFAULT 'SHARED_DRIVE',
    `folderId` VARCHAR(191) NOT NULL,
    `driveId` VARCHAR(191) NULL,
    `name` VARCHAR(191) NOT NULL,
    `isPrimary` BOOLEAN NOT NULL DEFAULT false,
    `webViewLink` TEXT NULL,
    `linkedById` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `EngagementDriveFolder_engagementId_idx`(`engagementId`),
    INDEX `EngagementDriveFolder_driveId_idx`(`driveId`),
    INDEX `EngagementDriveFolder_folderId_idx`(`folderId`),
    INDEX `EngagementDriveFolder_linkedById_idx`(`linkedById`),
    INDEX `EngagementDriveFolder_linkKind_idx`(`linkKind`),
    UNIQUE INDEX `EngagementDriveFolder_engagementId_folderId_key`(`engagementId`, `folderId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ClientRequest` (
    `id` VARCHAR(191) NOT NULL,
    `selectedServices` JSON NOT NULL,
    `financialYears` JSON NOT NULL,
    `notes` TEXT NULL,
    `status` VARCHAR(191) NOT NULL DEFAULT 'pending',
    `submittedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `reviewedById` VARCHAR(191) NULL,
    `reviewedAt` DATETIME(3) NULL,
    `rejectionReason` TEXT NULL,
    `clientId` VARCHAR(191) NOT NULL,
    `firmId` VARCHAR(191) NOT NULL,

    INDEX `ClientRequest_clientId_idx`(`clientId`),
    INDEX `ClientRequest_firmId_idx`(`firmId`),
    INDEX `ClientRequest_status_idx`(`status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `DocumentTemplate` (
    `id` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `category` VARCHAR(191) NOT NULL,
    `serviceTypes` JSON NULL,
    `subject` VARCHAR(191) NOT NULL,
    `body` LONGTEXT NOT NULL,
    `attachPdf` BOOLEAN NOT NULL DEFAULT false,
    `variables` JSON NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    `firmId` VARCHAR(191) NOT NULL,
    `createdById` VARCHAR(191) NULL,

    INDEX `DocumentTemplate_firmId_idx`(`firmId`),
    INDEX `DocumentTemplate_category_idx`(`category`),
    INDEX `DocumentTemplate_isActive_idx`(`isActive`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `TemplateSend` (
    `id` VARCHAR(191) NOT NULL,
    `filledSubject` VARCHAR(191) NULL,
    `filledContent` LONGTEXT NOT NULL,
    `sentAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `scheduledAt` DATETIME(3) NULL,
    `deliveryStatus` VARCHAR(191) NOT NULL DEFAULT 'sent',
    `templateId` VARCHAR(191) NOT NULL,
    `clientId` VARCHAR(191) NOT NULL,
    `engagementId` VARCHAR(191) NULL,
    `sentById` VARCHAR(191) NOT NULL,

    INDEX `TemplateSend_templateId_idx`(`templateId`),
    INDEX `TemplateSend_clientId_idx`(`clientId`),
    INDEX `TemplateSend_engagementId_idx`(`engagementId`),
    INDEX `TemplateSend_sentAt_idx`(`sentAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `EngagementLetter` (
    `id` VARCHAR(191) NOT NULL,
    `subjectLine` TEXT NULL,
    `generatedContent` LONGTEXT NULL,
    `docxPath` VARCHAR(191) NULL,
    `pdfPath` VARCHAR(191) NULL,
    `status` VARCHAR(191) NOT NULL DEFAULT 'draft',
    `fees` JSON NULL,
    `partnerName` VARCHAR(191) NULL,
    `partnerDesignation` VARCHAR(191) NULL DEFAULT 'Partner',
    `sentAt` DATETIME(3) NULL,
    `signedAt` DATETIME(3) NULL,
    `signedDocumentUrl` VARCHAR(191) NULL,
    `clientSignatoryName` VARCHAR(191) NULL,
    `signatureImagePath` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    `engagementId` VARCHAR(191) NOT NULL,
    `clientId` VARCHAR(191) NOT NULL,
    `templateId` VARCHAR(191) NULL,
    `createdById` VARCHAR(191) NOT NULL,

    UNIQUE INDEX `EngagementLetter_engagementId_key`(`engagementId`),
    INDEX `EngagementLetter_clientId_idx`(`clientId`),
    INDEX `EngagementLetter_status_idx`(`status`),
    INDEX `EngagementLetter_templateId_idx`(`templateId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ClientAuditQuery` (
    `id` VARCHAR(191) NOT NULL,
    `subject` VARCHAR(191) NOT NULL,
    `body` TEXT NOT NULL,
    `status` VARCHAR(191) NOT NULL DEFAULT 'Open',
    `response` TEXT NULL,
    `respondedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    `engagementId` VARCHAR(191) NOT NULL,
    `clientId` VARCHAR(191) NOT NULL,
    `createdById` VARCHAR(191) NOT NULL,
    `respondedById` VARCHAR(191) NULL,

    INDEX `ClientAuditQuery_engagementId_idx`(`engagementId`),
    INDEX `ClientAuditQuery_clientId_idx`(`clientId`),
    INDEX `ClientAuditQuery_status_idx`(`status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `EngagementMember` (
    `id` VARCHAR(191) NOT NULL,
    `role` VARCHAR(191) NOT NULL DEFAULT 'Preparer',
    `teamRole` VARCHAR(191) NULL,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,
    `assignedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `engagementId` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,

    INDEX `EngagementMember_userId_idx`(`userId`),
    INDEX `EngagementMember_teamRole_idx`(`teamRole`),
    UNIQUE INDEX `EngagementMember_engagementId_userId_key`(`engagementId`, `userId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Document` (
    `id` VARCHAR(191) NOT NULL,
    `fileName` VARCHAR(191) NOT NULL,
    `originalName` VARCHAR(191) NOT NULL,
    `mimeType` VARCHAR(191) NOT NULL,
    `size` INTEGER NOT NULL,
    `storagePath` VARCHAR(191) NOT NULL,
    `category` VARCHAR(191) NULL,
    `folder` VARCHAR(191) NOT NULL DEFAULT 'Current File',
    `version` INTEGER NOT NULL DEFAULT 1,
    `parentId` VARCHAR(191) NULL,
    `isOcrProcessed` BOOLEAN NOT NULL DEFAULT false,
    `ocrText` LONGTEXT NULL,
    `source` VARCHAR(191) NOT NULL DEFAULT 'UPLOAD',
    `externalId` VARCHAR(191) NULL,
    `visibility` VARCHAR(191) NOT NULL DEFAULT 'ENGAGEMENT',
    `firmId` VARCHAR(191) NULL,
    `clientId` VARCHAR(191) NULL,
    `indexStatus` VARCHAR(191) NOT NULL DEFAULT 'PENDING',
    `indexedAt` DATETIME(3) NULL,
    `driveModifiedAt` DATETIME(3) NULL,
    `syncedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `engagementId` VARCHAR(191) NULL,
    `uploadedById` VARCHAR(191) NOT NULL,
    `workpaperId` VARCHAR(191) NULL,

    INDEX `Document_engagementId_idx`(`engagementId`),
    INDEX `Document_uploadedById_idx`(`uploadedById`),
    INDEX `Document_workpaperId_idx`(`workpaperId`),
    INDEX `Document_firmId_idx`(`firmId`),
    INDEX `Document_visibility_idx`(`visibility`),
    INDEX `Document_indexStatus_idx`(`indexStatus`),
    UNIQUE INDEX `Document_firmId_externalId_key`(`firmId`, `externalId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `GoogleDriveConnection` (
    `id` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `firmId` VARCHAR(191) NOT NULL,
    `googleEmail` VARCHAR(191) NULL,
    `encryptedRefreshToken` TEXT NOT NULL,
    `encryptedAccessToken` TEXT NULL,
    `accessTokenExpiresAt` DATETIME(3) NULL,
    `folderIds` TEXT NULL,
    `defaultEngagementId` VARCHAR(191) NULL,
    `lastSyncAt` DATETIME(3) NULL,
    `startPageToken` VARCHAR(191) NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `GoogleDriveConnection_userId_key`(`userId`),
    INDEX `GoogleDriveConnection_firmId_idx`(`firmId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `DocumentRequest` (
    `id` VARCHAR(191) NOT NULL,
    `title` VARCHAR(191) NOT NULL,
    `description` TEXT NULL,
    `status` VARCHAR(191) NOT NULL DEFAULT 'Pending',
    `dueDate` DATETIME(3) NULL,
    `clientNotes` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    `engagementId` VARCHAR(191) NOT NULL,

    INDEX `DocumentRequest_engagementId_idx`(`engagementId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Workpaper` (
    `id` VARCHAR(191) NOT NULL,
    `reference` VARCHAR(191) NOT NULL,
    `title` VARCHAR(191) NOT NULL,
    `section` VARCHAR(191) NOT NULL,
    `type` VARCHAR(191) NOT NULL DEFAULT 'Standard',
    `content` LONGTEXT NULL,
    `status` VARCHAR(191) NOT NULL DEFAULT 'Draft',
    `conclusion` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    `engagementId` VARCHAR(191) NOT NULL,
    `preparedById` VARCHAR(191) NOT NULL,

    INDEX `Workpaper_engagementId_idx`(`engagementId`),
    INDEX `Workpaper_preparedById_idx`(`preparedById`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `AuditStep` (
    `id` VARCHAR(191) NOT NULL,
    `stepNumber` INTEGER NOT NULL,
    `description` TEXT NOT NULL,
    `procedure` TEXT NULL,
    `isCompleted` BOOLEAN NOT NULL DEFAULT false,
    `result` TEXT NULL,
    `notes` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    `workpaperId` VARCHAR(191) NOT NULL,

    INDEX `AuditStep_workpaperId_idx`(`workpaperId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ReviewComment` (
    `id` VARCHAR(191) NOT NULL,
    `content` TEXT NOT NULL,
    `isResolved` BOOLEAN NOT NULL DEFAULT false,
    `parentId` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    `workpaperId` VARCHAR(191) NOT NULL,
    `authorId` VARCHAR(191) NOT NULL,

    INDEX `ReviewComment_workpaperId_idx`(`workpaperId`),
    INDEX `ReviewComment_authorId_idx`(`authorId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `SignOff` (
    `id` VARCHAR(191) NOT NULL,
    `type` VARCHAR(191) NOT NULL,
    `status` VARCHAR(191) NOT NULL DEFAULT 'Pending',
    `comments` TEXT NULL,
    `signedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `workpaperId` VARCHAR(191) NULL,
    `engagementId` VARCHAR(191) NULL,
    `userId` VARCHAR(191) NOT NULL,

    INDEX `SignOff_workpaperId_idx`(`workpaperId`),
    INDEX `SignOff_engagementId_idx`(`engagementId`),
    INDEX `SignOff_userId_idx`(`userId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Observation` (
    `id` VARCHAR(191) NOT NULL,
    `title` VARCHAR(191) NOT NULL,
    `severity` VARCHAR(191) NOT NULL DEFAULT 'Moderate',
    `criteria` TEXT NULL,
    `condition` TEXT NULL,
    `cause` TEXT NULL,
    `effect` TEXT NULL,
    `recommendation` TEXT NULL,
    `managementResponse` TEXT NULL,
    `status` VARCHAR(191) NOT NULL DEFAULT 'Open',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    `engagementId` VARCHAR(191) NOT NULL,

    INDEX `Observation_engagementId_idx`(`engagementId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Report` (
    `id` VARCHAR(191) NOT NULL,
    `type` VARCHAR(191) NOT NULL,
    `title` VARCHAR(191) NOT NULL,
    `content` LONGTEXT NULL,
    `status` VARCHAR(191) NOT NULL DEFAULT 'Draft',
    `version` INTEGER NOT NULL DEFAULT 1,
    `sharedWithClient` BOOLEAN NOT NULL DEFAULT false,
    `sharedWithClientAt` DATETIME(3) NULL,
    `clientAcknowledgedAt` DATETIME(3) NULL,
    `clientAcknowledgedById` VARCHAR(191) NULL,
    `clientQueryText` TEXT NULL,
    `clientQueryAt` DATETIME(3) NULL,
    `generatedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    `engagementId` VARCHAR(191) NOT NULL,

    INDEX `Report_engagementId_idx`(`engagementId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Form3CDClause` (
    `id` VARCHAR(191) NOT NULL,
    `clauseNumber` INTEGER NOT NULL,
    `clauseTitle` VARCHAR(191) NOT NULL,
    `response` TEXT NULL,
    `remarks` TEXT NULL,
    `isApplicable` BOOLEAN NOT NULL DEFAULT true,
    `isCompleted` BOOLEAN NOT NULL DEFAULT false,
    `reportId` VARCHAR(191) NOT NULL,

    INDEX `Form3CDClause_reportId_idx`(`reportId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `TimeEntry` (
    `id` VARCHAR(191) NOT NULL,
    `date` DATETIME(3) NOT NULL,
    `hours` DOUBLE NOT NULL,
    `workType` VARCHAR(191) NULL,
    `stage` VARCHAR(191) NULL,
    `description` TEXT NULL,
    `notes` TEXT NULL,
    `isBillable` BOOLEAN NOT NULL DEFAULT true,
    `source` VARCHAR(191) NOT NULL DEFAULT 'manual',
    `startedAt` DATETIME(3) NULL,
    `endedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `clientName` VARCHAR(191) NULL,
    `compOff` BOOLEAN NOT NULL DEFAULT false,
    `engagementId` VARCHAR(191) NULL,
    `userId` VARCHAR(191) NOT NULL,
    `supervisorId` VARCHAR(191) NULL,
    `taskId` VARCHAR(191) NULL,

    INDEX `TimeEntry_engagementId_idx`(`engagementId`),
    INDEX `TimeEntry_userId_idx`(`userId`),
    INDEX `TimeEntry_date_idx`(`date`),
    INDEX `TimeEntry_taskId_idx`(`taskId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `TimesheetDay` (
    `id` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `date` DATETIME(3) NOT NULL,
    `status` VARCHAR(191) NOT NULL DEFAULT 'Draft',
    `submittedAt` DATETIME(3) NULL,
    `reviewedById` VARCHAR(191) NULL,
    `reviewedAt` DATETIME(3) NULL,
    `reviewNote` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `TimesheetDay_status_idx`(`status`),
    INDEX `TimesheetDay_date_idx`(`date`),
    UNIQUE INDEX `TimesheetDay_userId_date_key`(`userId`, `date`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Deadline` (
    `id` VARCHAR(191) NOT NULL,
    `title` VARCHAR(191) NOT NULL,
    `type` VARCHAR(191) NOT NULL,
    `dueDate` DATETIME(3) NOT NULL,
    `status` VARCHAR(191) NOT NULL DEFAULT 'On Track',
    `assignedTo` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    `engagementId` VARCHAR(191) NOT NULL,

    INDEX `Deadline_engagementId_idx`(`engagementId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Notification` (
    `id` VARCHAR(191) NOT NULL,
    `title` VARCHAR(191) NOT NULL,
    `message` TEXT NOT NULL,
    `type` VARCHAR(191) NOT NULL DEFAULT 'info',
    `isRead` BOOLEAN NOT NULL DEFAULT false,
    `link` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `userId` VARCHAR(191) NOT NULL,

    INDEX `Notification_userId_idx`(`userId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `NavAttentionAck` (
    `userId` VARCHAR(191) NOT NULL,
    `scope` VARCHAR(191) NOT NULL,
    `ackedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    PRIMARY KEY (`userId`, `scope`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Office` (
    `id` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `address` VARCHAR(191) NULL,
    `latitude` DOUBLE NULL,
    `longitude` DOUBLE NULL,
    `geofenceRadius` INTEGER NOT NULL DEFAULT 500,
    `firmId` VARCHAR(191) NOT NULL,

    INDEX `Office_firmId_idx`(`firmId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Attendance` (
    `id` VARCHAR(191) NOT NULL,
    `date` DATETIME(3) NOT NULL,
    `checkIn` DATETIME(3) NULL,
    `checkOut` DATETIME(3) NULL,
    `status` VARCHAR(191) NOT NULL DEFAULT 'present',
    `totalActiveSeconds` INTEGER NOT NULL DEFAULT 0,
    `totalAwaySeconds` INTEGER NOT NULL DEFAULT 0,
    `location` VARCHAR(191) NULL,
    `lateBand` VARCHAR(191) NULL,
    `clientName` VARCHAR(191) NULL,
    `bioPresent` BOOLEAN NULL,
    `forgiven` BOOLEAN NOT NULL DEFAULT false,
    `forgivenReason` VARCHAR(191) NULL,
    `forgivenById` VARCHAR(191) NULL,
    `wfhApprovedById` VARCHAR(191) NULL,
    `gpsLat` DOUBLE NULL,
    `gpsLng` DOUBLE NULL,
    `gpsAccuracy` DOUBLE NULL,
    `ipAddress` VARCHAR(191) NULL,
    `method` VARCHAR(191) NOT NULL DEFAULT 'face',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `userId` VARCHAR(191) NOT NULL,
    `officeId` VARCHAR(191) NULL,

    INDEX `Attendance_userId_idx`(`userId`),
    INDEX `Attendance_officeId_idx`(`officeId`),
    INDEX `Attendance_userId_date_idx`(`userId`, `date`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `BiometricDay` (
    `id` VARCHAR(191) NOT NULL,
    `firmId` VARCHAR(191) NOT NULL,
    `employeeCode` VARCHAR(191) NOT NULL,
    `bioName` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NULL,
    `date` DATETIME(3) NOT NULL,
    `inTime` VARCHAR(191) NULL,
    `outTime` VARCHAR(191) NULL,
    `workHrs` VARCHAR(191) NULL,
    `checkInDeviationMinutes` INTEGER NULL,
    `checkOutDeviationMinutes` INTEGER NULL,
    `deviationFlag` BOOLEAN NOT NULL DEFAULT false,
    `importedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `BiometricDay_firmId_userId_date_idx`(`firmId`, `userId`, `date`),
    INDEX `BiometricDay_firmId_date_idx`(`firmId`, `date`),
    INDEX `BiometricDay_userId_date_idx`(`userId`, `date`),
    UNIQUE INDEX `BiometricDay_firmId_employeeCode_date_key`(`firmId`, `employeeCode`, `date`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `WfhApproval` (
    `id` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `date` DATETIME(3) NOT NULL,
    `approvedById` VARCHAR(191) NOT NULL,
    `note` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `WfhApproval_userId_idx`(`userId`),
    UNIQUE INDEX `WfhApproval_userId_date_key`(`userId`, `date`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `FirmLookupValue` (
    `id` VARCHAR(191) NOT NULL,
    `firmId` VARCHAR(191) NOT NULL,
    `kind` VARCHAR(191) NOT NULL,
    `value` VARCHAR(191) NOT NULL,
    `label` VARCHAR(191) NULL,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `FirmLookupValue_firmId_kind_idx`(`firmId`, `kind`),
    UNIQUE INDEX `FirmLookupValue_firmId_kind_value_key`(`firmId`, `kind`, `value`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `CompOffRequest` (
    `id` VARCHAR(191) NOT NULL,
    `firmId` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `workDate` DATETIME(3) NOT NULL,
    `days` DOUBLE NOT NULL DEFAULT 1,
    `reason` TEXT NULL,
    `assignedManagerId` VARCHAR(191) NULL,
    `status` VARCHAR(191) NOT NULL DEFAULT 'Pending',
    `managerApprovedById` VARCHAR(191) NULL,
    `managerApprovedAt` DATETIME(3) NULL,
    `managerRemark` TEXT NULL,
    `hrCreditedById` VARCHAR(191) NULL,
    `hrCreditedAt` DATETIME(3) NULL,
    `rejectedById` VARCHAR(191) NULL,
    `rejectedAt` DATETIME(3) NULL,
    `rejectionReason` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `CompOffRequest_firmId_status_idx`(`firmId`, `status`),
    INDEX `CompOffRequest_userId_idx`(`userId`),
    INDEX `CompOffRequest_workDate_idx`(`workDate`),
    INDEX `CompOffRequest_assignedManagerId_idx`(`assignedManagerId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `LeaveRequest` (
    `id` VARCHAR(191) NOT NULL,
    `type` VARCHAR(191) NOT NULL,
    `examLevel` VARCHAR(191) NULL,
    `fromDate` DATETIME(3) NOT NULL,
    `toDate` DATETIME(3) NOT NULL,
    `days` DOUBLE NOT NULL,
    `halfDay` BOOLEAN NOT NULL DEFAULT false,
    `reason` TEXT NULL,
    `status` VARCHAR(191) NOT NULL DEFAULT 'Pending',
    `managerApprovedAt` DATETIME(3) NULL,
    `managerApprovedBy` VARCHAR(191) NULL,
    `partnerApprovedAt` DATETIME(3) NULL,
    `partnerApprovedBy` VARCHAR(191) NULL,
    `rejectedAt` DATETIME(3) NULL,
    `rejectedBy` VARCHAR(191) NULL,
    `rejectionReason` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `approverId` VARCHAR(191) NULL,

    INDEX `LeaveRequest_userId_idx`(`userId`),
    INDEX `LeaveRequest_approverId_idx`(`approverId`),
    INDEX `LeaveRequest_status_idx`(`status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `CopilotSession` (
    `id` VARCHAR(191) NOT NULL,
    `title` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `engagementId` VARCHAR(191) NULL,

    INDEX `CopilotSession_userId_idx`(`userId`),
    INDEX `CopilotSession_engagementId_idx`(`engagementId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `CopilotMessage` (
    `id` VARCHAR(191) NOT NULL,
    `role` VARCHAR(191) NOT NULL,
    `content` LONGTEXT NOT NULL,
    `citations` TEXT NULL,
    `wasAccepted` BOOLEAN NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `sessionId` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NULL,

    INDEX `CopilotMessage_sessionId_idx`(`sessionId`),
    INDEX `CopilotMessage_userId_idx`(`userId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `AuditLog` (
    `id` VARCHAR(191) NOT NULL,
    `action` VARCHAR(191) NOT NULL,
    `entity` VARCHAR(191) NOT NULL,
    `entityId` VARCHAR(191) NULL,
    `details` LONGTEXT NULL,
    `ipAddress` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `userId` VARCHAR(191) NOT NULL,

    INDEX `AuditLog_userId_idx`(`userId`),
    INDEX `AuditLog_entity_entityId_idx`(`entity`, `entityId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `EmployeeProfile` (
    `id` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `dateOfBirth` DATETIME(3) NULL,
    `gender` VARCHAR(191) NULL,
    `bloodGroup` VARCHAR(191) NULL,
    `maritalStatus` VARCHAR(191) NULL,
    `fatherName` VARCHAR(191) NULL,
    `pan` VARCHAR(191) NULL,
    `aadhaar` VARCHAR(191) NULL,
    `passportNo` VARCHAR(191) NULL,
    `uanNumber` VARCHAR(191) NULL,
    `currentAddress` TEXT NULL,
    `currentCity` VARCHAR(191) NULL,
    `currentState` VARCHAR(191) NULL,
    `currentPincode` VARCHAR(191) NULL,
    `permanentAddress` TEXT NULL,
    `permanentCity` VARCHAR(191) NULL,
    `permanentState` VARCHAR(191) NULL,
    `permanentPincode` VARCHAR(191) NULL,
    `bankName` VARCHAR(191) NULL,
    `bankBranch` VARCHAR(191) NULL,
    `accountNumber` VARCHAR(191) NULL,
    `ifscCode` VARCHAR(191) NULL,
    `emergencyName` VARCHAR(191) NULL,
    `emergencyRelation` VARCHAR(191) NULL,
    `emergencyPhone` VARCHAR(191) NULL,
    `joiningDate` DATETIME(3) NULL,
    `department` VARCHAR(191) NULL,
    `employeeCode` VARCHAR(191) NULL,
    `employmentType` VARCHAR(191) NULL,
    `probationEnd` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `EmployeeProfile_userId_key`(`userId`),
    INDEX `EmployeeProfile_employeeCode_idx`(`employeeCode`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `SalaryStructure` (
    `id` VARCHAR(191) NOT NULL,
    `employeeProfileId` VARCHAR(191) NOT NULL,
    `basicSalary` DOUBLE NOT NULL DEFAULT 0,
    `hra` DOUBLE NOT NULL DEFAULT 0,
    `da` DOUBLE NOT NULL DEFAULT 0,
    `specialAllowance` DOUBLE NOT NULL DEFAULT 0,
    `conveyance` DOUBLE NOT NULL DEFAULT 0,
    `medicalAllowance` DOUBLE NOT NULL DEFAULT 0,
    `otherAllowances` DOUBLE NOT NULL DEFAULT 0,
    `pf` DOUBLE NOT NULL DEFAULT 0,
    `esi` DOUBLE NOT NULL DEFAULT 0,
    `professionalTax` DOUBLE NOT NULL DEFAULT 0,
    `tds` DOUBLE NOT NULL DEFAULT 0,
    `otherDeductions` DOUBLE NOT NULL DEFAULT 0,
    `ctc` DOUBLE NOT NULL DEFAULT 0,
    `effectiveFrom` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `SalaryStructure_employeeProfileId_key`(`employeeProfileId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `EmployeeDocument` (
    `id` VARCHAR(191) NOT NULL,
    `employeeProfileId` VARCHAR(191) NOT NULL,
    `docType` VARCHAR(191) NOT NULL,
    `fileName` VARCHAR(191) NOT NULL,
    `originalName` VARCHAR(191) NOT NULL,
    `mimeType` VARCHAR(191) NOT NULL,
    `size` INTEGER NOT NULL,
    `storagePath` VARCHAR(191) NOT NULL,
    `uploadedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `EmployeeDocument_employeeProfileId_idx`(`employeeProfileId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ClientContact` (
    `id` VARCHAR(191) NOT NULL,
    `clientId` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `designation` VARCHAR(191) NULL,
    `email` VARCHAR(191) NULL,
    `phone` VARCHAR(191) NULL,
    `isPrimary` BOOLEAN NOT NULL DEFAULT false,
    `department` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `ClientContact_clientId_idx`(`clientId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ClientDirector` (
    `id` VARCHAR(191) NOT NULL,
    `clientId` VARCHAR(191) NOT NULL,
    `din` VARCHAR(191) NULL,
    `name` VARCHAR(191) NOT NULL,
    `designation` VARCHAR(191) NULL,
    `pan` VARCHAR(191) NULL,
    `aadhaar` VARCHAR(191) NULL,
    `email` VARCHAR(191) NULL,
    `phone` VARCHAR(191) NULL,
    `appointmentDate` DATETIME(3) NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `ClientDirector_clientId_idx`(`clientId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ClientDocument` (
    `id` VARCHAR(191) NOT NULL,
    `clientId` VARCHAR(191) NOT NULL,
    `docType` VARCHAR(191) NOT NULL,
    `fileName` VARCHAR(191) NOT NULL,
    `originalName` VARCHAR(191) NOT NULL,
    `mimeType` VARCHAR(191) NOT NULL,
    `size` INTEGER NOT NULL,
    `storagePath` VARCHAR(191) NOT NULL,
    `financialYear` VARCHAR(191) NULL,
    `uploadedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `ClientDocument_clientId_idx`(`clientId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ApprovalWorkflow` (
    `id` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `entityType` VARCHAR(191) NOT NULL,
    `description` VARCHAR(191) NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `firmId` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `ApprovalWorkflow_firmId_idx`(`firmId`),
    INDEX `ApprovalWorkflow_entityType_idx`(`entityType`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ApprovalWorkflowStep` (
    `id` VARCHAR(191) NOT NULL,
    `workflowId` VARCHAR(191) NOT NULL,
    `stepOrder` INTEGER NOT NULL,
    `approverRole` VARCHAR(191) NULL,
    `approverUserId` VARCHAR(191) NULL,
    `autoEscalateDays` INTEGER NULL,

    INDEX `ApprovalWorkflowStep_workflowId_idx`(`workflowId`),
    UNIQUE INDEX `ApprovalWorkflowStep_workflowId_stepOrder_key`(`workflowId`, `stepOrder`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ApprovalRequest` (
    `id` VARCHAR(191) NOT NULL,
    `workflowId` VARCHAR(191) NOT NULL,
    `entityType` VARCHAR(191) NOT NULL,
    `entityId` VARCHAR(191) NOT NULL,
    `title` VARCHAR(191) NOT NULL,
    `description` TEXT NULL,
    `status` VARCHAR(191) NOT NULL DEFAULT 'Pending',
    `currentStep` INTEGER NOT NULL DEFAULT 1,
    `priority` VARCHAR(191) NOT NULL DEFAULT 'Normal',
    `requesterId` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `ApprovalRequest_workflowId_idx`(`workflowId`),
    INDEX `ApprovalRequest_requesterId_idx`(`requesterId`),
    INDEX `ApprovalRequest_entityType_entityId_idx`(`entityType`, `entityId`),
    INDEX `ApprovalRequest_status_idx`(`status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ApprovalStep` (
    `id` VARCHAR(191) NOT NULL,
    `requestId` VARCHAR(191) NOT NULL,
    `stepOrder` INTEGER NOT NULL,
    `status` VARCHAR(191) NOT NULL DEFAULT 'Pending',
    `comments` TEXT NULL,
    `actionAt` DATETIME(3) NULL,
    `approverId` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `ApprovalStep_requestId_idx`(`requestId`),
    INDEX `ApprovalStep_approverId_idx`(`approverId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ChatRoom` (
    `id` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NULL,
    `type` VARCHAR(191) NOT NULL DEFAULT 'direct',
    `description` VARCHAR(191) NULL,
    `engagementId` VARCHAR(191) NULL,
    `isArchived` BOOLEAN NOT NULL DEFAULT false,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `ChatRoom_engagementId_idx`(`engagementId`),
    INDEX `ChatRoom_type_idx`(`type`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ChatParticipant` (
    `id` VARCHAR(191) NOT NULL,
    `roomId` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `role` VARCHAR(191) NOT NULL DEFAULT 'member',
    `lastReadAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `isMuted` BOOLEAN NOT NULL DEFAULT false,
    `isPinned` BOOLEAN NOT NULL DEFAULT false,
    `isArchived` BOOLEAN NOT NULL DEFAULT false,
    `joinedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `ChatParticipant_userId_idx`(`userId`),
    UNIQUE INDEX `ChatParticipant_roomId_userId_key`(`roomId`, `userId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ChatMessage` (
    `id` VARCHAR(191) NOT NULL,
    `roomId` VARCHAR(191) NOT NULL,
    `senderId` VARCHAR(191) NOT NULL,
    `content` TEXT NOT NULL,
    `messageType` VARCHAR(191) NOT NULL DEFAULT 'text',
    `fileName` VARCHAR(191) NULL,
    `fileOriginalName` VARCHAR(191) NULL,
    `fileMimeType` VARCHAR(191) NULL,
    `fileSize` INTEGER NULL,
    `fileData` LONGBLOB NULL,
    `parentId` VARCHAR(191) NULL,
    `forwardedFromMessageId` VARCHAR(191) NULL,
    `forwardedFromSenderName` VARCHAR(191) NULL,
    `isEdited` BOOLEAN NOT NULL DEFAULT false,
    `isDeleted` BOOLEAN NOT NULL DEFAULT false,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `ChatMessage_roomId_idx`(`roomId`),
    INDEX `ChatMessage_senderId_idx`(`senderId`),
    INDEX `ChatMessage_createdAt_idx`(`createdAt`),
    INDEX `ChatMessage_parentId_idx`(`parentId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ChatMessageReaction` (
    `id` VARCHAR(191) NOT NULL,
    `messageId` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `emoji` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `ChatMessageReaction_messageId_idx`(`messageId`),
    UNIQUE INDEX `ChatMessageReaction_messageId_userId_key`(`messageId`, `userId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ChatMessageStar` (
    `id` VARCHAR(191) NOT NULL,
    `messageId` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `roomId` VARCHAR(191) NOT NULL,
    `starredAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `ChatMessageStar_userId_idx`(`userId`),
    INDEX `ChatMessageStar_roomId_idx`(`roomId`),
    UNIQUE INDEX `ChatMessageStar_messageId_userId_key`(`messageId`, `userId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ChatPinnedMessage` (
    `id` VARCHAR(191) NOT NULL,
    `roomId` VARCHAR(191) NOT NULL,
    `messageId` VARCHAR(191) NOT NULL,
    `pinnedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `ChatPinnedMessage_roomId_idx`(`roomId`),
    UNIQUE INDEX `ChatPinnedMessage_roomId_messageId_key`(`roomId`, `messageId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `DocumentShare` (
    `id` VARCHAR(191) NOT NULL,
    `documentId` VARCHAR(191) NOT NULL,
    `shareToken` VARCHAR(191) NOT NULL,
    `sharedById` VARCHAR(191) NOT NULL,
    `sharedWithEmail` VARCHAR(191) NULL,
    `sharedWithUserId` VARCHAR(191) NULL,
    `permission` VARCHAR(191) NOT NULL DEFAULT 'view',
    `password` VARCHAR(191) NULL,
    `expiresAt` DATETIME(3) NULL,
    `accessCount` INTEGER NOT NULL DEFAULT 0,
    `maxAccess` INTEGER NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `DocumentShare_shareToken_key`(`shareToken`),
    INDEX `DocumentShare_documentId_idx`(`documentId`),
    INDEX `DocumentShare_sharedById_idx`(`sharedById`),
    INDEX `DocumentShare_shareToken_idx`(`shareToken`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `KycDocument` (
    `id` VARCHAR(191) NOT NULL,
    `clientId` VARCHAR(191) NOT NULL,
    `docType` VARCHAR(191) NOT NULL,
    `status` VARCHAR(191) NOT NULL DEFAULT 'Pending',
    `storagePath` VARCHAR(191) NULL,
    `fileName` VARCHAR(191) NULL,
    `notes` TEXT NULL,
    `receivedAt` DATETIME(3) NULL,
    `verifiedAt` DATETIME(3) NULL,
    `verifiedById` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `KycDocument_clientId_idx`(`clientId`),
    INDEX `KycDocument_status_idx`(`status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `EngagementStageHistory` (
    `id` VARCHAR(191) NOT NULL,
    `engagementId` VARCHAR(191) NOT NULL,
    `fromStage` VARCHAR(191) NULL,
    `toStage` VARCHAR(191) NOT NULL,
    `notes` TEXT NULL,
    `actorId` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `EngagementStageHistory_engagementId_idx`(`engagementId`),
    INDEX `EngagementStageHistory_actorId_idx`(`actorId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `DataChecklistItem` (
    `id` VARCHAR(191) NOT NULL,
    `engagementId` VARCHAR(191) NOT NULL,
    `title` VARCHAR(191) NOT NULL,
    `description` TEXT NULL,
    `status` VARCHAR(191) NOT NULL DEFAULT 'Requested',
    `requestedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `receivedAt` DATETIME(3) NULL,
    `lastFollowupAt` DATETIME(3) NULL,
    `followupCount` INTEGER NOT NULL DEFAULT 0,
    `escalatedAt` DATETIME(3) NULL,
    `documentId` VARCHAR(191) NULL,
    `revisionNotes` TEXT NULL,
    `revisionRequestedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `DataChecklistItem_engagementId_idx`(`engagementId`),
    INDEX `DataChecklistItem_status_idx`(`status`),
    INDEX `DataChecklistItem_documentId_idx`(`documentId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Task` (
    `id` VARCHAR(191) NOT NULL,
    `title` VARCHAR(191) NOT NULL,
    `description` TEXT NULL,
    `priority` VARCHAR(191) NOT NULL DEFAULT 'Normal',
    `status` VARCHAR(191) NOT NULL DEFAULT 'not_started',
    `dueDate` DATETIME(3) NULL,
    `proposedTimeline` VARCHAR(191) NULL,
    `estimatedHours` DOUBLE NULL,
    `notes` TEXT NULL,
    `completedAt` DATETIME(3) NULL,
    `pipelineStage` VARCHAR(191) NULL,
    `assigneeId` VARCHAR(191) NOT NULL,
    `createdById` VARCHAR(191) NOT NULL,
    `engagementId` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `Task_assigneeId_idx`(`assigneeId`),
    INDEX `Task_status_idx`(`status`),
    INDEX `Task_dueDate_idx`(`dueDate`),
    INDEX `Task_pipelineStage_idx`(`pipelineStage`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ClientStopwatch` (
    `id` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `engagementId` VARCHAR(191) NOT NULL,
    `taskId` VARCHAR(191) NULL,
    `workType` VARCHAR(191) NOT NULL DEFAULT 'Audit',
    `stage` VARCHAR(191) NULL,
    `startedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `isPaused` BOOLEAN NOT NULL DEFAULT false,
    `pausedAt` DATETIME(3) NULL,
    `notes` TEXT NULL,

    UNIQUE INDEX `ClientStopwatch_userId_key`(`userId`),
    INDEX `ClientStopwatch_userId_idx`(`userId`),
    INDEX `ClientStopwatch_taskId_idx`(`taskId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `StaffWorkStatus` (
    `userId` VARCHAR(191) NOT NULL,
    `activityStatus` VARCHAR(191) NOT NULL DEFAULT 'offline',
    `currentEngagementId` VARCHAR(191) NULL,
    `currentStage` VARCHAR(191) NULL,
    `timerStartedAt` DATETIME(3) NULL,
    `lastActiveAt` DATETIME(3) NULL,
    `awaySince` DATETIME(3) NULL,
    `statusChangedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `StaffWorkStatus_activityStatus_idx`(`activityStatus`),
    PRIMARY KEY (`userId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `StipendRecord` (
    `id` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `month` INTEGER NOT NULL,
    `year` INTEGER NOT NULL,
    `articleYear` INTEGER NOT NULL,
    `amount` DOUBLE NOT NULL,
    `status` VARCHAR(191) NOT NULL DEFAULT 'Pending',
    `paidAt` DATETIME(3) NULL,
    `notes` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `StipendRecord_userId_idx`(`userId`),
    INDEX `StipendRecord_status_idx`(`status`),
    UNIQUE INDEX `StipendRecord_userId_month_year_key`(`userId`, `month`, `year`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ArticleshipRecord` (
    `id` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `registrationNo` VARCHAR(191) NULL,
    `startDate` DATETIME(3) NOT NULL,
    `expectedEndDate` DATETIME(3) NOT NULL,
    `actualEndDate` DATETIME(3) NULL,
    `examLeaveUsed` DOUBLE NOT NULL DEFAULT 0,
    `casualLeaveUsed` DOUBLE NOT NULL DEFAULT 0,
    `sickLeaveUsed` DOUBLE NOT NULL DEFAULT 0,
    `firmLeaveCredit` DOUBLE NOT NULL DEFAULT 24,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `ArticleshipRecord_userId_key`(`userId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `PasswordVaultEntry` (
    `id` VARCHAR(191) NOT NULL,
    `clientId` VARCHAR(191) NOT NULL,
    `portalName` VARCHAR(191) NOT NULL,
    `username` VARCHAR(191) NOT NULL,
    `passwordEnc` TEXT NOT NULL,
    `notes` TEXT NULL,
    `lastSyncedAt` DATETIME(3) NULL,
    `createdById` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `PasswordVaultEntry_clientId_idx`(`clientId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `VaultAccessLog` (
    `id` VARCHAR(191) NOT NULL,
    `entryId` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `action` VARCHAR(191) NOT NULL DEFAULT 'view',
    `ipAddress` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `VaultAccessLog_entryId_idx`(`entryId`),
    INDEX `VaultAccessLog_userId_idx`(`userId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `UdinLog` (
    `id` VARCHAR(191) NOT NULL,
    `udin` VARCHAR(191) NOT NULL,
    `caName` VARCHAR(191) NOT NULL,
    `caUserId` VARCHAR(191) NOT NULL,
    `clientId` VARCHAR(191) NOT NULL,
    `documentType` VARCHAR(191) NOT NULL,
    `engagementId` VARCHAR(191) NULL,
    `generatedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `status` VARCHAR(191) NOT NULL DEFAULT 'Active',
    `revokedAt` DATETIME(3) NULL,
    `revokeReason` TEXT NULL,

    UNIQUE INDEX `UdinLog_udin_key`(`udin`),
    INDEX `UdinLog_clientId_idx`(`clientId`),
    INDEX `UdinLog_engagementId_idx`(`engagementId`),
    INDEX `UdinLog_status_idx`(`status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Invoice` (
    `id` VARCHAR(191) NOT NULL,
    `invoiceNo` VARCHAR(191) NOT NULL,
    `clientId` VARCHAR(191) NOT NULL,
    `engagementId` VARCHAR(191) NULL,
    `amount` DOUBLE NOT NULL,
    `tax` DOUBLE NOT NULL DEFAULT 0,
    `totalAmount` DOUBLE NOT NULL,
    `currency` VARCHAR(191) NOT NULL DEFAULT 'INR',
    `description` TEXT NULL,
    `issueDate` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `dueDate` DATETIME(3) NOT NULL,
    `status` VARCHAR(191) NOT NULL DEFAULT 'Unpaid',
    `paidAmount` DOUBLE NOT NULL DEFAULT 0,
    `createdById` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `Invoice_invoiceNo_key`(`invoiceNo`),
    INDEX `Invoice_clientId_idx`(`clientId`),
    INDEX `Invoice_engagementId_idx`(`engagementId`),
    INDEX `Invoice_status_idx`(`status`),
    INDEX `Invoice_dueDate_idx`(`dueDate`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Payment` (
    `id` VARCHAR(191) NOT NULL,
    `invoiceId` VARCHAR(191) NOT NULL,
    `amount` DOUBLE NOT NULL,
    `method` VARCHAR(191) NULL,
    `reference` VARCHAR(191) NULL,
    `paidAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `notes` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `Payment_invoiceId_idx`(`invoiceId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ClientPortalUser` (
    `id` VARCHAR(191) NOT NULL,
    `clientId` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NULL,
    `email` VARCHAR(191) NOT NULL,
    `passwordHash` VARCHAR(191) NOT NULL,
    `fullName` VARCHAR(191) NOT NULL,
    `mobile` VARCHAR(191) NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `lastLoginAt` DATETIME(3) NULL,
    `refreshToken` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `ClientPortalUser_userId_key`(`userId`),
    UNIQUE INDEX `ClientPortalUser_email_key`(`email`),
    INDEX `ClientPortalUser_clientId_idx`(`clientId`),
    INDEX `ClientPortalUser_userId_idx`(`userId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `OtpVerification` (
    `id` VARCHAR(191) NOT NULL,
    `clientPortalUserId` VARCHAR(191) NULL,
    `mobile` VARCHAR(191) NULL,
    `email` VARCHAR(191) NULL,
    `purpose` VARCHAR(191) NOT NULL,
    `otpHash` VARCHAR(191) NOT NULL,
    `expiresAt` DATETIME(3) NOT NULL,
    `verifiedAt` DATETIME(3) NULL,
    `attempts` INTEGER NOT NULL DEFAULT 0,
    `reference` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `OtpVerification_clientPortalUserId_idx`(`clientPortalUserId`),
    INDEX `OtpVerification_purpose_idx`(`purpose`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `CommsLog` (
    `id` VARCHAR(191) NOT NULL,
    `clientId` VARCHAR(191) NULL,
    `engagementId` VARCHAR(191) NULL,
    `channel` VARCHAR(191) NOT NULL DEFAULT 'email',
    `templateKey` VARCHAR(191) NOT NULL,
    `toAddress` VARCHAR(191) NOT NULL,
    `ccAddress` VARCHAR(191) NULL,
    `subject` VARCHAR(191) NOT NULL,
    `body` LONGTEXT NOT NULL,
    `status` VARCHAR(191) NOT NULL DEFAULT 'failed',
    `errorMessage` TEXT NULL,
    `sentAt` DATETIME(3) NULL,
    `metadata` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `CommsLog_clientId_idx`(`clientId`),
    INDEX `CommsLog_engagementId_idx`(`engagementId`),
    INDEX `CommsLog_status_idx`(`status`),
    INDEX `CommsLog_templateKey_idx`(`templateKey`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `EmailThreadMessage` (
    `id` VARCHAR(191) NOT NULL,
    `messageId` VARCHAR(191) NOT NULL,
    `inReplyTo` VARCHAR(191) NULL,
    `referencesHdr` TEXT NULL,
    `direction` VARCHAR(191) NOT NULL,
    `threadRootId` VARCHAR(191) NULL,
    `subject` VARCHAR(191) NOT NULL,
    `fromAddress` VARCHAR(191) NOT NULL,
    `toAddress` VARCHAR(191) NOT NULL,
    `ccAddress` VARCHAR(191) NULL,
    `bodyText` LONGTEXT NULL,
    `bodyHtml` LONGTEXT NULL,
    `clientId` VARCHAR(191) NULL,
    `engagementId` VARCHAR(191) NULL,
    `commsLogId` VARCHAR(191) NULL,
    `teamUserIds` TEXT NULL,
    `imapUid` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `EmailThreadMessage_messageId_key`(`messageId`),
    INDEX `EmailThreadMessage_threadRootId_idx`(`threadRootId`),
    INDEX `EmailThreadMessage_engagementId_idx`(`engagementId`),
    INDEX `EmailThreadMessage_clientId_idx`(`clientId`),
    INDEX `EmailThreadMessage_direction_idx`(`direction`),
    INDEX `EmailThreadMessage_imapUid_idx`(`imapUid`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `EmailOutbox` (
    `id` VARCHAR(191) NOT NULL,
    `clientId` VARCHAR(191) NULL,
    `engagementId` VARCHAR(191) NULL,
    `toAddress` VARCHAR(191) NOT NULL,
    `ccAddress` VARCHAR(191) NULL,
    `subject` VARCHAR(191) NOT NULL,
    `body` LONGTEXT NOT NULL,
    `templateKey` VARCHAR(191) NOT NULL DEFAULT 'other',
    `metadata` LONGTEXT NULL,
    `attachments` LONGTEXT NULL,
    `scheduledAt` DATETIME(3) NOT NULL,
    `status` VARCHAR(191) NOT NULL DEFAULT 'scheduled',
    `attempts` INTEGER NOT NULL DEFAULT 0,
    `maxAttempts` INTEGER NOT NULL DEFAULT 5,
    `retryAt` DATETIME(3) NULL,
    `lastAttemptAt` DATETIME(3) NULL,
    `sentAt` DATETIME(3) NULL,
    `failedAt` DATETIME(3) NULL,
    `errorMessage` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `EmailOutbox_status_scheduledAt_idx`(`status`, `scheduledAt`),
    INDEX `EmailOutbox_status_retryAt_idx`(`status`, `retryAt`),
    INDEX `EmailOutbox_clientId_idx`(`clientId`),
    INDEX `EmailOutbox_engagementId_idx`(`engagementId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `HierarchyLevel` (
    `id` VARCHAR(191) NOT NULL,
    `code` VARCHAR(191) NOT NULL,
    `title` VARCHAR(191) NOT NULL,
    `sortOrder` INTEGER NOT NULL,
    `systemRole` VARCHAR(191) NOT NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `HierarchyLevel_code_key`(`code`),
    INDEX `HierarchyLevel_sortOrder_idx`(`sortOrder`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `EngagementPeriod` (
    `id` VARCHAR(191) NOT NULL,
    `periodKey` VARCHAR(191) NOT NULL,
    `label` VARCHAR(191) NOT NULL,
    `dueDate` DATETIME(3) NULL,
    `currentStage` VARCHAR(191) NOT NULL DEFAULT 'Data Request',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    `engagementId` VARCHAR(191) NOT NULL,

    INDEX `EngagementPeriod_engagementId_idx`(`engagementId`),
    UNIQUE INDEX `EngagementPeriod_engagementId_periodKey_key`(`engagementId`, `periodKey`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `FirmService` (
    `id` VARCHAR(191) NOT NULL,
    `code` VARCHAR(191) NOT NULL,
    `domain` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `dueRule` VARCHAR(191) NULL,
    `recurrence` VARCHAR(191) NULL,
    `templateId` VARCHAR(191) NOT NULL,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,
    `isSystem` BOOLEAN NOT NULL DEFAULT false,
    `archivedAt` DATETIME(3) NULL,
    `archivedById` VARCHAR(191) NULL,
    `restoredAt` DATETIME(3) NULL,
    `restoredById` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    `firmId` VARCHAR(191) NOT NULL,
    `createdById` VARCHAR(191) NULL,

    INDEX `FirmService_firmId_archivedAt_idx`(`firmId`, `archivedAt`),
    INDEX `FirmService_firmId_domain_idx`(`firmId`, `domain`),
    INDEX `FirmService_archivedById_idx`(`archivedById`),
    INDEX `FirmService_restoredById_idx`(`restoredById`),
    UNIQUE INDEX `FirmService_firmId_code_key`(`firmId`, `code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `RecurringSchedule` (
    `id` VARCHAR(191) NOT NULL,
    `engagementTemplateId` VARCHAR(191) NOT NULL,
    `clientId` VARCHAR(191) NOT NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `frequency` VARCHAR(191) NOT NULL,
    `triggerDay` INTEGER NULL,
    `triggerTime` VARCHAR(191) NOT NULL DEFAULT '09:00',
    `triggerDates` TEXT NULL,
    `triggerMonth` VARCHAR(191) NULL,
    `autoCreateStartDate` DATETIME(3) NOT NULL,
    `autoCreateEndDate` DATETIME(3) NULL,
    `autoSendDataRequestLetter` BOOLEAN NOT NULL DEFAULT true,
    `lastCreatedAt` DATETIME(3) NULL,
    `nextCreateAt` DATETIME(3) NULL,
    `createdById` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `RecurringSchedule_clientId_idx`(`clientId`),
    INDEX `RecurringSchedule_isActive_idx`(`isActive`),
    INDEX `RecurringSchedule_nextCreateAt_idx`(`nextCreateAt`),
    UNIQUE INDEX `RecurringSchedule_clientId_engagementTemplateId_key`(`clientId`, `engagementTemplateId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `LateHoursClaim` (
    `id` VARCHAR(191) NOT NULL,
    `staffId` VARCHAR(191) NOT NULL,
    `date` DATE NOT NULL,
    `normalEndTime` VARCHAR(191) NOT NULL,
    `actualEndTime` VARCHAR(191) NOT NULL,
    `computerLogoffTime` VARCHAR(191) NULL,
    `fingerprintLogoffTime` VARCHAR(191) NULL,
    `hoursOvertime` DOUBLE NOT NULL,
    `reason` TEXT NOT NULL,
    `engagementId` VARCHAR(191) NULL,
    `status` VARCHAR(191) NOT NULL DEFAULT 'pending',
    `reviewedById` VARCHAR(191) NULL,
    `reviewedAt` DATETIME(3) NULL,
    `managerNotes` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `LateHoursClaim_staffId_idx`(`staffId`),
    INDEX `LateHoursClaim_status_idx`(`status`),
    INDEX `LateHoursClaim_date_idx`(`date`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ExpenseClaim` (
    `id` VARCHAR(191) NOT NULL,
    `firmId` VARCHAR(191) NOT NULL,
    `staffId` VARCHAR(191) NOT NULL,
    `claimType` VARCHAR(191) NOT NULL,
    `lateHoursClaimId` VARCHAR(191) NULL,
    `expenseDate` DATE NOT NULL,
    `amount` DECIMAL(12, 2) NOT NULL,
    `approvedAmount` DECIMAL(12, 2) NULL,
    `engagementId` VARCHAR(191) NULL,
    `clientId` VARCHAR(191) NULL,
    `workType` VARCHAR(191) NULL,
    `workTypeOther` VARCHAR(191) NULL,
    `description` TEXT NULL,
    `travelTime` VARCHAR(191) NULL,
    `jurisdiction` VARCHAR(191) NULL,
    `centreState` VARCHAR(191) NULL,
    `location` VARCHAR(191) NULL,
    `mapLink` VARCHAR(191) NULL,
    `visitedById` VARCHAR(191) NULL,
    `period` VARCHAR(191) NULL,
    `issue` TEXT NULL,
    `replyFromDepartment` TEXT NULL,
    `travelMode` VARCHAR(191) NULL,
    `claimStatus` VARCHAR(191) NOT NULL DEFAULT 'pending_approval',
    `processingStatus` VARCHAR(191) NOT NULL DEFAULT 'unprocessed',
    `policyFlags` JSON NULL,
    `ocrDetectedAmount` DECIMAL(12, 2) NULL,
    `ocrStatus` VARCHAR(191) NOT NULL DEFAULT 'pending',
    `expensePayerId` VARCHAR(191) NULL,
    `participantCount` INTEGER NOT NULL DEFAULT 1,
    `managerReviewedById` VARCHAR(191) NULL,
    `managerReviewedAt` DATETIME(3) NULL,
    `rejectReasonInternal` TEXT NULL,
    `partialApproveReason` TEXT NULL,
    `batchId` VARCHAR(191) NULL,
    `paidById` VARCHAR(191) NULL,
    `paidAt` DATETIME(3) NULL,
    `paymentRef` VARCHAR(191) NULL,
    `paymentMode` VARCHAR(191) NULL,
    `submittedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `ExpenseClaim_lateHoursClaimId_key`(`lateHoursClaimId`),
    INDEX `ExpenseClaim_firmId_idx`(`firmId`),
    INDEX `ExpenseClaim_staffId_idx`(`staffId`),
    INDEX `ExpenseClaim_claimStatus_idx`(`claimStatus`),
    INDEX `ExpenseClaim_processingStatus_idx`(`processingStatus`),
    INDEX `ExpenseClaim_expenseDate_idx`(`expenseDate`),
    INDEX `ExpenseClaim_batchId_idx`(`batchId`),
    INDEX `ExpenseClaim_claimType_idx`(`claimType`),
    INDEX `ExpenseClaim_expensePayerId_idx`(`expensePayerId`),
    INDEX `ExpenseClaim_visitedById_idx`(`visitedById`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ExpenseClaimParticipant` (
    `id` VARCHAR(191) NOT NULL,
    `claimId` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `engagementId` VARCHAR(191) NULL,
    `clientId` VARCHAR(191) NULL,
    `workType` VARCHAR(191) NULL,
    `workTypeOther` VARCHAR(191) NULL,
    `notes` TEXT NULL,
    `amountShare` DECIMAL(12, 2) NOT NULL,
    `managerId` VARCHAR(191) NULL,

    INDEX `ExpenseClaimParticipant_claimId_idx`(`claimId`),
    INDEX `ExpenseClaimParticipant_userId_idx`(`userId`),
    INDEX `ExpenseClaimParticipant_managerId_idx`(`managerId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ExpenseClaimManagerApproval` (
    `id` VARCHAR(191) NOT NULL,
    `claimId` VARCHAR(191) NOT NULL,
    `managerId` VARCHAR(191) NOT NULL,
    `status` VARCHAR(191) NOT NULL DEFAULT 'pending',
    `teamAmount` DECIMAL(12, 2) NOT NULL,
    `approvedAmount` DECIMAL(12, 2) NULL,
    `rejectReasonInternal` TEXT NULL,
    `partialApproveReason` TEXT NULL,
    `reviewedById` VARCHAR(191) NULL,
    `reviewedAt` DATETIME(3) NULL,

    INDEX `ExpenseClaimManagerApproval_claimId_idx`(`claimId`),
    INDEX `ExpenseClaimManagerApproval_managerId_idx`(`managerId`),
    INDEX `ExpenseClaimManagerApproval_status_idx`(`status`),
    UNIQUE INDEX `ExpenseClaimManagerApproval_claimId_managerId_key`(`claimId`, `managerId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ExpenseClaimReceipt` (
    `id` VARCHAR(191) NOT NULL,
    `expenseClaimId` VARCHAR(191) NOT NULL,
    `fileName` VARCHAR(191) NOT NULL,
    `storagePath` VARCHAR(191) NOT NULL,
    `mimeType` VARCHAR(191) NULL,
    `uploadedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `ExpenseClaimReceipt_expenseClaimId_idx`(`expenseClaimId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ClaimBatch` (
    `id` VARCHAR(191) NOT NULL,
    `firmId` VARCHAR(191) NOT NULL,
    `label` VARCHAR(191) NOT NULL,
    `batchType` VARCHAR(191) NULL,
    `status` VARCHAR(191) NOT NULL DEFAULT 'sent',
    `createdById` VARCHAR(191) NOT NULL,
    `partnerApprovedById` VARCHAR(191) NULL,
    `partnerApprovedAt` DATETIME(3) NULL,
    `accountsApprovedAt` DATETIME(3) NULL,
    `paidAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `ClaimBatch_firmId_idx`(`firmId`),
    INDEX `ClaimBatch_status_idx`(`status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ClaimAuditEvent` (
    `id` VARCHAR(191) NOT NULL,
    `claimId` VARCHAR(191) NOT NULL,
    `batchId` VARCHAR(191) NULL,
    `actorId` VARCHAR(191) NULL,
    `action` VARCHAR(191) NOT NULL,
    `details` JSON NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `ClaimAuditEvent_claimId_idx`(`claimId`),
    INDEX `ClaimAuditEvent_batchId_idx`(`batchId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `DeptVisitClaim` (
    `id` VARCHAR(191) NOT NULL,
    `staffId` VARCHAR(191) NOT NULL,
    `date` DATE NOT NULL,
    `department` VARCHAR(191) NOT NULL,
    `departmentDetails` TEXT NOT NULL,
    `purpose` TEXT NOT NULL,
    `engagementId` VARCHAR(191) NOT NULL,
    `travelExpense` DOUBLE NULL,
    `receiptUrl` VARCHAR(191) NULL,
    `departureTime` VARCHAR(191) NOT NULL,
    `returnTime` VARCHAR(191) NOT NULL,
    `status` VARCHAR(191) NOT NULL DEFAULT 'pending',
    `reviewedById` VARCHAR(191) NULL,
    `reviewedAt` DATETIME(3) NULL,
    `managerNotes` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `DeptVisitClaim_staffId_idx`(`staffId`),
    INDEX `DeptVisitClaim_status_idx`(`status`),
    INDEX `DeptVisitClaim_engagementId_idx`(`engagementId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ClientGstNotice` (
    `id` VARCHAR(191) NOT NULL,
    `firmId` VARCHAR(191) NOT NULL,
    `clientId` VARCHAR(191) NOT NULL,
    `noticeOrderId` VARCHAR(191) NOT NULL,
    `importOrder` INTEGER NOT NULL DEFAULT 0,
    `portalType` VARCHAR(191) NULL,
    `portalDescription` TEXT NULL,
    `portalIssueDate` DATE NULL,
    `portalDueDate` DATE NULL,
    `portalDueKind` VARCHAR(191) NOT NULL DEFAULT 'unclear',
    `portalPeriod` VARCHAR(191) NULL,
    `portalSourceStatus` VARCHAR(191) NULL,
    `portalAssignedTo` VARCHAR(191) NULL,
    `overrideType` VARCHAR(191) NULL,
    `overrideDescription` TEXT NULL,
    `overrideIssueDate` DATE NULL,
    `overrideDueDate` DATE NULL,
    `overrideDueKind` VARCHAR(191) NULL,
    `overridePeriod` VARCHAR(191) NULL,
    `appStatus` VARCHAR(191) NOT NULL DEFAULT 'Auto',
    `customStatus` VARCHAR(191) NULL,
    `followUp` VARCHAR(191) NOT NULL DEFAULT 'None',
    `customFollowUp` VARCHAR(191) NULL,
    `followUpDueDate` DATE NULL,
    `assignedTo` VARCHAR(191) NULL,
    `notes` TEXT NULL,
    `viewState` VARCHAR(191) NOT NULL DEFAULT 'New',
    `seenAt` DATETIME(3) NULL,
    `editedBy` VARCHAR(191) NULL,
    `editedAt` DATETIME(3) NULL,
    `version` INTEGER NOT NULL DEFAULT 1,
    `lastImportedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `ClientGstNotice_firmId_clientId_idx`(`firmId`, `clientId`),
    INDEX `ClientGstNotice_viewState_idx`(`viewState`),
    INDEX `ClientGstNotice_importOrder_idx`(`importOrder`),
    UNIQUE INDEX `ClientGstNotice_clientId_noticeOrderId_key`(`clientId`, `noticeOrderId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `GovernmentNotice` (
    `id` VARCHAR(191) NOT NULL,
    `clientId` VARCHAR(191) NOT NULL,
    `portal` VARCHAR(191) NOT NULL,
    `noticeType` VARCHAR(191) NOT NULL,
    `adjudicationLevel` VARCHAR(191) NULL,
    `referenceNumber` VARCHAR(191) NULL,
    `dateOfNotice` DATE NULL,
    `dueDate` DATE NULL,
    `subject` TEXT NOT NULL,
    `status` VARCHAR(191) NOT NULL DEFAULT 'pending',
    `engagementId` VARCHAR(191) NULL,
    `fetchedAt` DATETIME(3) NULL,
    `rawData` JSON NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `GovernmentNotice_clientId_idx`(`clientId`),
    INDEX `GovernmentNotice_portal_idx`(`portal`),
    INDEX `GovernmentNotice_status_idx`(`status`),
    INDEX `GovernmentNotice_dueDate_idx`(`dueDate`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `RolePermission` ADD CONSTRAINT `RolePermission_roleId_fkey` FOREIGN KEY (`roleId`) REFERENCES `Role`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `RolePermission` ADD CONSTRAINT `RolePermission_permissionId_fkey` FOREIGN KEY (`permissionId`) REFERENCES `Permission`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `User` ADD CONSTRAINT `User_roleId_fkey` FOREIGN KEY (`roleId`) REFERENCES `Role`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `User` ADD CONSTRAINT `User_hierarchyLevelId_fkey` FOREIGN KEY (`hierarchyLevelId`) REFERENCES `HierarchyLevel`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `User` ADD CONSTRAINT `User_reportsToId_fkey` FOREIGN KEY (`reportsToId`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `User` ADD CONSTRAINT `User_firmId_fkey` FOREIGN KEY (`firmId`) REFERENCES `Firm`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Client` ADD CONSTRAINT `Client_firmId_fkey` FOREIGN KEY (`firmId`) REFERENCES `Firm`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Client` ADD CONSTRAINT `Client_createdById_fkey` FOREIGN KEY (`createdById`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Client` ADD CONSTRAINT `Client_importedById_fkey` FOREIGN KEY (`importedById`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Client` ADD CONSTRAINT `Client_archivedById_fkey` FOREIGN KEY (`archivedById`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Client` ADD CONSTRAINT `Client_restoredById_fkey` FOREIGN KEY (`restoredById`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Engagement` ADD CONSTRAINT `Engagement_parentEngagementId_fkey` FOREIGN KEY (`parentEngagementId`) REFERENCES `Engagement`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Engagement` ADD CONSTRAINT `Engagement_clientRequestId_fkey` FOREIGN KEY (`clientRequestId`) REFERENCES `ClientRequest`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Engagement` ADD CONSTRAINT `Engagement_teamLastChangedById_fkey` FOREIGN KEY (`teamLastChangedById`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Engagement` ADD CONSTRAINT `Engagement_clientId_fkey` FOREIGN KEY (`clientId`) REFERENCES `Client`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Engagement` ADD CONSTRAINT `Engagement_firmId_fkey` FOREIGN KEY (`firmId`) REFERENCES `Firm`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Engagement` ADD CONSTRAINT `Engagement_createdById_fkey` FOREIGN KEY (`createdById`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Engagement` ADD CONSTRAINT `Engagement_importedById_fkey` FOREIGN KEY (`importedById`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Engagement` ADD CONSTRAINT `Engagement_archivedById_fkey` FOREIGN KEY (`archivedById`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Engagement` ADD CONSTRAINT `Engagement_restoredById_fkey` FOREIGN KEY (`restoredById`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `EngagementDriveFolder` ADD CONSTRAINT `EngagementDriveFolder_engagementId_fkey` FOREIGN KEY (`engagementId`) REFERENCES `Engagement`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `EngagementDriveFolder` ADD CONSTRAINT `EngagementDriveFolder_linkedById_fkey` FOREIGN KEY (`linkedById`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ClientRequest` ADD CONSTRAINT `ClientRequest_clientId_fkey` FOREIGN KEY (`clientId`) REFERENCES `Client`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ClientRequest` ADD CONSTRAINT `ClientRequest_firmId_fkey` FOREIGN KEY (`firmId`) REFERENCES `Firm`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `DocumentTemplate` ADD CONSTRAINT `DocumentTemplate_firmId_fkey` FOREIGN KEY (`firmId`) REFERENCES `Firm`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `DocumentTemplate` ADD CONSTRAINT `DocumentTemplate_createdById_fkey` FOREIGN KEY (`createdById`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `TemplateSend` ADD CONSTRAINT `TemplateSend_templateId_fkey` FOREIGN KEY (`templateId`) REFERENCES `DocumentTemplate`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `TemplateSend` ADD CONSTRAINT `TemplateSend_clientId_fkey` FOREIGN KEY (`clientId`) REFERENCES `Client`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `TemplateSend` ADD CONSTRAINT `TemplateSend_engagementId_fkey` FOREIGN KEY (`engagementId`) REFERENCES `Engagement`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `TemplateSend` ADD CONSTRAINT `TemplateSend_sentById_fkey` FOREIGN KEY (`sentById`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `EngagementLetter` ADD CONSTRAINT `EngagementLetter_engagementId_fkey` FOREIGN KEY (`engagementId`) REFERENCES `Engagement`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `EngagementLetter` ADD CONSTRAINT `EngagementLetter_clientId_fkey` FOREIGN KEY (`clientId`) REFERENCES `Client`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `EngagementLetter` ADD CONSTRAINT `EngagementLetter_templateId_fkey` FOREIGN KEY (`templateId`) REFERENCES `DocumentTemplate`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `EngagementLetter` ADD CONSTRAINT `EngagementLetter_createdById_fkey` FOREIGN KEY (`createdById`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ClientAuditQuery` ADD CONSTRAINT `ClientAuditQuery_engagementId_fkey` FOREIGN KEY (`engagementId`) REFERENCES `Engagement`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ClientAuditQuery` ADD CONSTRAINT `ClientAuditQuery_clientId_fkey` FOREIGN KEY (`clientId`) REFERENCES `Client`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ClientAuditQuery` ADD CONSTRAINT `ClientAuditQuery_createdById_fkey` FOREIGN KEY (`createdById`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ClientAuditQuery` ADD CONSTRAINT `ClientAuditQuery_respondedById_fkey` FOREIGN KEY (`respondedById`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `EngagementMember` ADD CONSTRAINT `EngagementMember_engagementId_fkey` FOREIGN KEY (`engagementId`) REFERENCES `Engagement`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `EngagementMember` ADD CONSTRAINT `EngagementMember_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Document` ADD CONSTRAINT `Document_engagementId_fkey` FOREIGN KEY (`engagementId`) REFERENCES `Engagement`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Document` ADD CONSTRAINT `Document_uploadedById_fkey` FOREIGN KEY (`uploadedById`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Document` ADD CONSTRAINT `Document_workpaperId_fkey` FOREIGN KEY (`workpaperId`) REFERENCES `Workpaper`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `GoogleDriveConnection` ADD CONSTRAINT `GoogleDriveConnection_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `DocumentRequest` ADD CONSTRAINT `DocumentRequest_engagementId_fkey` FOREIGN KEY (`engagementId`) REFERENCES `Engagement`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Workpaper` ADD CONSTRAINT `Workpaper_engagementId_fkey` FOREIGN KEY (`engagementId`) REFERENCES `Engagement`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Workpaper` ADD CONSTRAINT `Workpaper_preparedById_fkey` FOREIGN KEY (`preparedById`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `AuditStep` ADD CONSTRAINT `AuditStep_workpaperId_fkey` FOREIGN KEY (`workpaperId`) REFERENCES `Workpaper`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ReviewComment` ADD CONSTRAINT `ReviewComment_workpaperId_fkey` FOREIGN KEY (`workpaperId`) REFERENCES `Workpaper`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ReviewComment` ADD CONSTRAINT `ReviewComment_authorId_fkey` FOREIGN KEY (`authorId`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `SignOff` ADD CONSTRAINT `SignOff_workpaperId_fkey` FOREIGN KEY (`workpaperId`) REFERENCES `Workpaper`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `SignOff` ADD CONSTRAINT `SignOff_engagementId_fkey` FOREIGN KEY (`engagementId`) REFERENCES `Engagement`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `SignOff` ADD CONSTRAINT `SignOff_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Observation` ADD CONSTRAINT `Observation_engagementId_fkey` FOREIGN KEY (`engagementId`) REFERENCES `Engagement`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Report` ADD CONSTRAINT `Report_engagementId_fkey` FOREIGN KEY (`engagementId`) REFERENCES `Engagement`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Form3CDClause` ADD CONSTRAINT `Form3CDClause_reportId_fkey` FOREIGN KEY (`reportId`) REFERENCES `Report`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `TimeEntry` ADD CONSTRAINT `TimeEntry_engagementId_fkey` FOREIGN KEY (`engagementId`) REFERENCES `Engagement`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `TimeEntry` ADD CONSTRAINT `TimeEntry_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `TimeEntry` ADD CONSTRAINT `TimeEntry_supervisorId_fkey` FOREIGN KEY (`supervisorId`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `TimeEntry` ADD CONSTRAINT `TimeEntry_taskId_fkey` FOREIGN KEY (`taskId`) REFERENCES `Task`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `TimesheetDay` ADD CONSTRAINT `TimesheetDay_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `TimesheetDay` ADD CONSTRAINT `TimesheetDay_reviewedById_fkey` FOREIGN KEY (`reviewedById`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Deadline` ADD CONSTRAINT `Deadline_engagementId_fkey` FOREIGN KEY (`engagementId`) REFERENCES `Engagement`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Notification` ADD CONSTRAINT `Notification_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `NavAttentionAck` ADD CONSTRAINT `NavAttentionAck_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Office` ADD CONSTRAINT `Office_firmId_fkey` FOREIGN KEY (`firmId`) REFERENCES `Firm`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Attendance` ADD CONSTRAINT `Attendance_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Attendance` ADD CONSTRAINT `Attendance_officeId_fkey` FOREIGN KEY (`officeId`) REFERENCES `Office`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `BiometricDay` ADD CONSTRAINT `BiometricDay_firmId_fkey` FOREIGN KEY (`firmId`) REFERENCES `Firm`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `BiometricDay` ADD CONSTRAINT `BiometricDay_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `FirmLookupValue` ADD CONSTRAINT `FirmLookupValue_firmId_fkey` FOREIGN KEY (`firmId`) REFERENCES `Firm`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `CompOffRequest` ADD CONSTRAINT `CompOffRequest_firmId_fkey` FOREIGN KEY (`firmId`) REFERENCES `Firm`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `CompOffRequest` ADD CONSTRAINT `CompOffRequest_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `CompOffRequest` ADD CONSTRAINT `CompOffRequest_assignedManagerId_fkey` FOREIGN KEY (`assignedManagerId`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `CompOffRequest` ADD CONSTRAINT `CompOffRequest_managerApprovedById_fkey` FOREIGN KEY (`managerApprovedById`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `CompOffRequest` ADD CONSTRAINT `CompOffRequest_hrCreditedById_fkey` FOREIGN KEY (`hrCreditedById`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `LeaveRequest` ADD CONSTRAINT `LeaveRequest_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `LeaveRequest` ADD CONSTRAINT `LeaveRequest_approverId_fkey` FOREIGN KEY (`approverId`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `CopilotSession` ADD CONSTRAINT `CopilotSession_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `CopilotSession` ADD CONSTRAINT `CopilotSession_engagementId_fkey` FOREIGN KEY (`engagementId`) REFERENCES `Engagement`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `CopilotMessage` ADD CONSTRAINT `CopilotMessage_sessionId_fkey` FOREIGN KEY (`sessionId`) REFERENCES `CopilotSession`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `CopilotMessage` ADD CONSTRAINT `CopilotMessage_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `AuditLog` ADD CONSTRAINT `AuditLog_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `EmployeeProfile` ADD CONSTRAINT `EmployeeProfile_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `SalaryStructure` ADD CONSTRAINT `SalaryStructure_employeeProfileId_fkey` FOREIGN KEY (`employeeProfileId`) REFERENCES `EmployeeProfile`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `EmployeeDocument` ADD CONSTRAINT `EmployeeDocument_employeeProfileId_fkey` FOREIGN KEY (`employeeProfileId`) REFERENCES `EmployeeProfile`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ClientContact` ADD CONSTRAINT `ClientContact_clientId_fkey` FOREIGN KEY (`clientId`) REFERENCES `Client`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ClientDirector` ADD CONSTRAINT `ClientDirector_clientId_fkey` FOREIGN KEY (`clientId`) REFERENCES `Client`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ClientDocument` ADD CONSTRAINT `ClientDocument_clientId_fkey` FOREIGN KEY (`clientId`) REFERENCES `Client`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ApprovalWorkflowStep` ADD CONSTRAINT `ApprovalWorkflowStep_workflowId_fkey` FOREIGN KEY (`workflowId`) REFERENCES `ApprovalWorkflow`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ApprovalRequest` ADD CONSTRAINT `ApprovalRequest_workflowId_fkey` FOREIGN KEY (`workflowId`) REFERENCES `ApprovalWorkflow`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ApprovalRequest` ADD CONSTRAINT `ApprovalRequest_requesterId_fkey` FOREIGN KEY (`requesterId`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ApprovalStep` ADD CONSTRAINT `ApprovalStep_requestId_fkey` FOREIGN KEY (`requestId`) REFERENCES `ApprovalRequest`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ApprovalStep` ADD CONSTRAINT `ApprovalStep_approverId_fkey` FOREIGN KEY (`approverId`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ChatParticipant` ADD CONSTRAINT `ChatParticipant_roomId_fkey` FOREIGN KEY (`roomId`) REFERENCES `ChatRoom`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ChatParticipant` ADD CONSTRAINT `ChatParticipant_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ChatMessage` ADD CONSTRAINT `ChatMessage_roomId_fkey` FOREIGN KEY (`roomId`) REFERENCES `ChatRoom`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ChatMessage` ADD CONSTRAINT `ChatMessage_senderId_fkey` FOREIGN KEY (`senderId`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ChatMessage` ADD CONSTRAINT `ChatMessage_parentId_fkey` FOREIGN KEY (`parentId`) REFERENCES `ChatMessage`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ChatMessageReaction` ADD CONSTRAINT `ChatMessageReaction_messageId_fkey` FOREIGN KEY (`messageId`) REFERENCES `ChatMessage`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ChatMessageReaction` ADD CONSTRAINT `ChatMessageReaction_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ChatMessageStar` ADD CONSTRAINT `ChatMessageStar_messageId_fkey` FOREIGN KEY (`messageId`) REFERENCES `ChatMessage`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ChatMessageStar` ADD CONSTRAINT `ChatMessageStar_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ChatPinnedMessage` ADD CONSTRAINT `ChatPinnedMessage_roomId_fkey` FOREIGN KEY (`roomId`) REFERENCES `ChatRoom`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ChatPinnedMessage` ADD CONSTRAINT `ChatPinnedMessage_messageId_fkey` FOREIGN KEY (`messageId`) REFERENCES `ChatMessage`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `KycDocument` ADD CONSTRAINT `KycDocument_clientId_fkey` FOREIGN KEY (`clientId`) REFERENCES `Client`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `KycDocument` ADD CONSTRAINT `KycDocument_verifiedById_fkey` FOREIGN KEY (`verifiedById`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `EngagementStageHistory` ADD CONSTRAINT `EngagementStageHistory_engagementId_fkey` FOREIGN KEY (`engagementId`) REFERENCES `Engagement`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `EngagementStageHistory` ADD CONSTRAINT `EngagementStageHistory_actorId_fkey` FOREIGN KEY (`actorId`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `DataChecklistItem` ADD CONSTRAINT `DataChecklistItem_engagementId_fkey` FOREIGN KEY (`engagementId`) REFERENCES `Engagement`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `DataChecklistItem` ADD CONSTRAINT `DataChecklistItem_documentId_fkey` FOREIGN KEY (`documentId`) REFERENCES `Document`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Task` ADD CONSTRAINT `Task_assigneeId_fkey` FOREIGN KEY (`assigneeId`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Task` ADD CONSTRAINT `Task_createdById_fkey` FOREIGN KEY (`createdById`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Task` ADD CONSTRAINT `Task_engagementId_fkey` FOREIGN KEY (`engagementId`) REFERENCES `Engagement`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ClientStopwatch` ADD CONSTRAINT `ClientStopwatch_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `StaffWorkStatus` ADD CONSTRAINT `StaffWorkStatus_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `StipendRecord` ADD CONSTRAINT `StipendRecord_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ArticleshipRecord` ADD CONSTRAINT `ArticleshipRecord_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `PasswordVaultEntry` ADD CONSTRAINT `PasswordVaultEntry_clientId_fkey` FOREIGN KEY (`clientId`) REFERENCES `Client`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `PasswordVaultEntry` ADD CONSTRAINT `PasswordVaultEntry_createdById_fkey` FOREIGN KEY (`createdById`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `VaultAccessLog` ADD CONSTRAINT `VaultAccessLog_entryId_fkey` FOREIGN KEY (`entryId`) REFERENCES `PasswordVaultEntry`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `VaultAccessLog` ADD CONSTRAINT `VaultAccessLog_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `UdinLog` ADD CONSTRAINT `UdinLog_caUserId_fkey` FOREIGN KEY (`caUserId`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `UdinLog` ADD CONSTRAINT `UdinLog_engagementId_fkey` FOREIGN KEY (`engagementId`) REFERENCES `Engagement`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Invoice` ADD CONSTRAINT `Invoice_clientId_fkey` FOREIGN KEY (`clientId`) REFERENCES `Client`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Invoice` ADD CONSTRAINT `Invoice_engagementId_fkey` FOREIGN KEY (`engagementId`) REFERENCES `Engagement`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Invoice` ADD CONSTRAINT `Invoice_createdById_fkey` FOREIGN KEY (`createdById`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Payment` ADD CONSTRAINT `Payment_invoiceId_fkey` FOREIGN KEY (`invoiceId`) REFERENCES `Invoice`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ClientPortalUser` ADD CONSTRAINT `ClientPortalUser_clientId_fkey` FOREIGN KEY (`clientId`) REFERENCES `Client`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `OtpVerification` ADD CONSTRAINT `OtpVerification_clientPortalUserId_fkey` FOREIGN KEY (`clientPortalUserId`) REFERENCES `ClientPortalUser`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `CommsLog` ADD CONSTRAINT `CommsLog_clientId_fkey` FOREIGN KEY (`clientId`) REFERENCES `Client`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `CommsLog` ADD CONSTRAINT `CommsLog_engagementId_fkey` FOREIGN KEY (`engagementId`) REFERENCES `Engagement`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `EmailThreadMessage` ADD CONSTRAINT `EmailThreadMessage_clientId_fkey` FOREIGN KEY (`clientId`) REFERENCES `Client`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `EmailThreadMessage` ADD CONSTRAINT `EmailThreadMessage_engagementId_fkey` FOREIGN KEY (`engagementId`) REFERENCES `Engagement`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `EmailOutbox` ADD CONSTRAINT `EmailOutbox_clientId_fkey` FOREIGN KEY (`clientId`) REFERENCES `Client`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `EmailOutbox` ADD CONSTRAINT `EmailOutbox_engagementId_fkey` FOREIGN KEY (`engagementId`) REFERENCES `Engagement`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `EngagementPeriod` ADD CONSTRAINT `EngagementPeriod_engagementId_fkey` FOREIGN KEY (`engagementId`) REFERENCES `Engagement`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `FirmService` ADD CONSTRAINT `FirmService_firmId_fkey` FOREIGN KEY (`firmId`) REFERENCES `Firm`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `FirmService` ADD CONSTRAINT `FirmService_createdById_fkey` FOREIGN KEY (`createdById`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `FirmService` ADD CONSTRAINT `FirmService_archivedById_fkey` FOREIGN KEY (`archivedById`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `FirmService` ADD CONSTRAINT `FirmService_restoredById_fkey` FOREIGN KEY (`restoredById`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `RecurringSchedule` ADD CONSTRAINT `RecurringSchedule_clientId_fkey` FOREIGN KEY (`clientId`) REFERENCES `Client`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `RecurringSchedule` ADD CONSTRAINT `RecurringSchedule_createdById_fkey` FOREIGN KEY (`createdById`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `LateHoursClaim` ADD CONSTRAINT `LateHoursClaim_staffId_fkey` FOREIGN KEY (`staffId`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `LateHoursClaim` ADD CONSTRAINT `LateHoursClaim_engagementId_fkey` FOREIGN KEY (`engagementId`) REFERENCES `Engagement`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `LateHoursClaim` ADD CONSTRAINT `LateHoursClaim_reviewedById_fkey` FOREIGN KEY (`reviewedById`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ExpenseClaim` ADD CONSTRAINT `ExpenseClaim_firmId_fkey` FOREIGN KEY (`firmId`) REFERENCES `Firm`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ExpenseClaim` ADD CONSTRAINT `ExpenseClaim_staffId_fkey` FOREIGN KEY (`staffId`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ExpenseClaim` ADD CONSTRAINT `ExpenseClaim_lateHoursClaimId_fkey` FOREIGN KEY (`lateHoursClaimId`) REFERENCES `LateHoursClaim`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ExpenseClaim` ADD CONSTRAINT `ExpenseClaim_engagementId_fkey` FOREIGN KEY (`engagementId`) REFERENCES `Engagement`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ExpenseClaim` ADD CONSTRAINT `ExpenseClaim_clientId_fkey` FOREIGN KEY (`clientId`) REFERENCES `Client`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ExpenseClaim` ADD CONSTRAINT `ExpenseClaim_visitedById_fkey` FOREIGN KEY (`visitedById`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ExpenseClaim` ADD CONSTRAINT `ExpenseClaim_expensePayerId_fkey` FOREIGN KEY (`expensePayerId`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ExpenseClaim` ADD CONSTRAINT `ExpenseClaim_managerReviewedById_fkey` FOREIGN KEY (`managerReviewedById`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ExpenseClaim` ADD CONSTRAINT `ExpenseClaim_batchId_fkey` FOREIGN KEY (`batchId`) REFERENCES `ClaimBatch`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ExpenseClaim` ADD CONSTRAINT `ExpenseClaim_paidById_fkey` FOREIGN KEY (`paidById`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ExpenseClaimParticipant` ADD CONSTRAINT `ExpenseClaimParticipant_claimId_fkey` FOREIGN KEY (`claimId`) REFERENCES `ExpenseClaim`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ExpenseClaimParticipant` ADD CONSTRAINT `ExpenseClaimParticipant_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ExpenseClaimParticipant` ADD CONSTRAINT `ExpenseClaimParticipant_engagementId_fkey` FOREIGN KEY (`engagementId`) REFERENCES `Engagement`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ExpenseClaimParticipant` ADD CONSTRAINT `ExpenseClaimParticipant_clientId_fkey` FOREIGN KEY (`clientId`) REFERENCES `Client`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ExpenseClaimParticipant` ADD CONSTRAINT `ExpenseClaimParticipant_managerId_fkey` FOREIGN KEY (`managerId`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ExpenseClaimManagerApproval` ADD CONSTRAINT `ExpenseClaimManagerApproval_claimId_fkey` FOREIGN KEY (`claimId`) REFERENCES `ExpenseClaim`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ExpenseClaimManagerApproval` ADD CONSTRAINT `ExpenseClaimManagerApproval_managerId_fkey` FOREIGN KEY (`managerId`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ExpenseClaimManagerApproval` ADD CONSTRAINT `ExpenseClaimManagerApproval_reviewedById_fkey` FOREIGN KEY (`reviewedById`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ExpenseClaimReceipt` ADD CONSTRAINT `ExpenseClaimReceipt_expenseClaimId_fkey` FOREIGN KEY (`expenseClaimId`) REFERENCES `ExpenseClaim`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ClaimBatch` ADD CONSTRAINT `ClaimBatch_firmId_fkey` FOREIGN KEY (`firmId`) REFERENCES `Firm`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ClaimBatch` ADD CONSTRAINT `ClaimBatch_createdById_fkey` FOREIGN KEY (`createdById`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ClaimBatch` ADD CONSTRAINT `ClaimBatch_partnerApprovedById_fkey` FOREIGN KEY (`partnerApprovedById`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ClaimAuditEvent` ADD CONSTRAINT `ClaimAuditEvent_claimId_fkey` FOREIGN KEY (`claimId`) REFERENCES `ExpenseClaim`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ClaimAuditEvent` ADD CONSTRAINT `ClaimAuditEvent_actorId_fkey` FOREIGN KEY (`actorId`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `DeptVisitClaim` ADD CONSTRAINT `DeptVisitClaim_staffId_fkey` FOREIGN KEY (`staffId`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `DeptVisitClaim` ADD CONSTRAINT `DeptVisitClaim_engagementId_fkey` FOREIGN KEY (`engagementId`) REFERENCES `Engagement`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `DeptVisitClaim` ADD CONSTRAINT `DeptVisitClaim_reviewedById_fkey` FOREIGN KEY (`reviewedById`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ClientGstNotice` ADD CONSTRAINT `ClientGstNotice_clientId_fkey` FOREIGN KEY (`clientId`) REFERENCES `Client`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `GovernmentNotice` ADD CONSTRAINT `GovernmentNotice_clientId_fkey` FOREIGN KEY (`clientId`) REFERENCES `Client`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `GovernmentNotice` ADD CONSTRAINT `GovernmentNotice_engagementId_fkey` FOREIGN KEY (`engagementId`) REFERENCES `Engagement`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
