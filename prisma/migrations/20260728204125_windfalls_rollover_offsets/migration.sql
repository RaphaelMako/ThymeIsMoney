-- CreateEnum
CREATE TYPE "WindfallTarget" AS ENUM ('SAVINGS', 'NEEDS', 'WANTS', 'CATEGORY');

-- AlterTable
ALTER TABLE "BudgetCategory" ADD COLUMN     "rolloverCap" DECIMAL(14,2),
ADD COLUMN     "rolloverEnabled" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "rolloverResetAt" TIMESTAMP(3),
ADD COLUMN     "rolloverResetMonths" INTEGER;

-- AlterTable
ALTER TABLE "BudgetProfile" ADD COLUMN     "windfallCategoryId" TEXT,
ADD COLUMN     "windfallTarget" "WindfallTarget" NOT NULL DEFAULT 'SAVINGS';

-- CreateTable
CREATE TABLE "TransactionOffset" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "creditTransactionId" TEXT NOT NULL,
    "expenseTransactionId" TEXT NOT NULL,
    "amount" DECIMAL(14,2) NOT NULL,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TransactionOffset_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "TransactionOffset_userId_idx" ON "TransactionOffset"("userId");

-- CreateIndex
CREATE INDEX "TransactionOffset_expenseTransactionId_idx" ON "TransactionOffset"("expenseTransactionId");

-- CreateIndex
CREATE UNIQUE INDEX "TransactionOffset_creditTransactionId_expenseTransactionId_key" ON "TransactionOffset"("creditTransactionId", "expenseTransactionId");

-- AddForeignKey
ALTER TABLE "TransactionOffset" ADD CONSTRAINT "TransactionOffset_creditTransactionId_fkey" FOREIGN KEY ("creditTransactionId") REFERENCES "Transaction"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TransactionOffset" ADD CONSTRAINT "TransactionOffset_expenseTransactionId_fkey" FOREIGN KEY ("expenseTransactionId") REFERENCES "Transaction"("id") ON DELETE CASCADE ON UPDATE CASCADE;

