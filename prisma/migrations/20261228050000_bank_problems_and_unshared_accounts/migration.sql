-- AlterTable
ALTER TABLE "PlaidItem" ADD COLUMN     "syncError" TEXT;

-- AlterTable
ALTER TABLE "BankAccount" ADD COLUMN     "isShared" BOOLEAN NOT NULL DEFAULT true;
