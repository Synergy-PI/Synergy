-- CreateTable
CREATE TABLE `MatchThesisReview` (
    `startupId` VARCHAR(191) NOT NULL,
    `investorId` VARCHAR(191) NOT NULL,
    `status` ENUM('PENDING', 'RUNNING', 'SUCCEEDED', 'FAILED') NOT NULL DEFAULT 'PENDING',
    `inputHash` CHAR(64) NOT NULL,
    `assessment` JSON NULL,
    `input` TEXT NULL,
    `aiModel` VARCHAR(120) NULL,
    `durationMs` INTEGER NULL,
    `error` VARCHAR(300) NULL,
    `requestedById` VARCHAR(191) NULL,
    `heartbeatAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `MatchThesisReview_investorId_idx`(`investorId`),
    INDEX `MatchThesisReview_status_updatedAt_idx`(`status`, `updatedAt`),
    PRIMARY KEY (`startupId`, `investorId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `MatchThesisReview` ADD CONSTRAINT `MatchThesisReview_startupId_fkey` FOREIGN KEY (`startupId`) REFERENCES `StartupProfile`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `MatchThesisReview` ADD CONSTRAINT `MatchThesisReview_investorId_fkey` FOREIGN KEY (`investorId`) REFERENCES `InvestorProfile`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
