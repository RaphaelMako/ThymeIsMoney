-- AlterTable
ALTER TABLE "PlaidItem" ADD COLUMN     "lastSyncAttemptAt" TIMESTAMP(3),
ADD COLUMN     "lastSyncedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "Transaction" ADD COLUMN     "refundLinkDismissed" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "TransactionOffset" ADD COLUMN     "automatic" BOOLEAN NOT NULL DEFAULT false;

