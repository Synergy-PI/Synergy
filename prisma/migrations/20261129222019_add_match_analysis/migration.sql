-- AlterTable
ALTER TABLE `InvestorProfile` ADD COLUMN `stages` JSON NULL;

-- AlterTable
ALTER TABLE `StartupProfile` ADD COLUMN `fundingAsk` INTEGER NULL;

-- CreateTable
CREATE TABLE `MatchAnalysis` (
    `id` VARCHAR(191) NOT NULL,
    `startupId` VARCHAR(191) NOT NULL,
    `investorId` VARCHAR(191) NOT NULL,
    `requestedById` VARCHAR(191) NOT NULL,
    `outcome` ENUM('RECOMMENDED', 'NOT_RECOMMENDED', 'NEEDS_REVIEW') NOT NULL,
    `result` JSON NOT NULL,
    `aiModel` VARCHAR(120) NULL,
    `version` VARCHAR(20) NOT NULL,
    `decision` ENUM('PENDING', 'CONTACT', 'DECLINED') NOT NULL DEFAULT 'PENDING',
    `decisionNote` VARCHAR(500) NULL,
    `decidedById` VARCHAR(191) NULL,
    `decidedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `MatchAnalysis_startupId_idx`(`startupId`),
    INDEX `MatchAnalysis_investorId_idx`(`investorId`),
    INDEX `MatchAnalysis_requestedById_createdAt_idx`(`requestedById`, `createdAt`),
    INDEX `MatchAnalysis_decidedById_idx`(`decidedById`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `_InvestorProfileToNiche` (
    `A` VARCHAR(191) NOT NULL,
    `B` INTEGER NOT NULL,

    UNIQUE INDEX `_InvestorProfileToNiche_AB_unique`(`A`, `B`),
    INDEX `_InvestorProfileToNiche_B_index`(`B`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `MatchAnalysis` ADD CONSTRAINT `MatchAnalysis_startupId_fkey` FOREIGN KEY (`startupId`) REFERENCES `StartupProfile`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `MatchAnalysis` ADD CONSTRAINT `MatchAnalysis_investorId_fkey` FOREIGN KEY (`investorId`) REFERENCES `InvestorProfile`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `MatchAnalysis` ADD CONSTRAINT `MatchAnalysis_requestedById_fkey` FOREIGN KEY (`requestedById`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `MatchAnalysis` ADD CONSTRAINT `MatchAnalysis_decidedById_fkey` FOREIGN KEY (`decidedById`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `_InvestorProfileToNiche` ADD CONSTRAINT `_InvestorProfileToNiche_A_fkey` FOREIGN KEY (`A`) REFERENCES `InvestorProfile`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `_InvestorProfileToNiche` ADD CONSTRAINT `_InvestorProfileToNiche_B_fkey` FOREIGN KEY (`B`) REFERENCES `Niche`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
