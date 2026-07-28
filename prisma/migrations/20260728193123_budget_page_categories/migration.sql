-- AlterTable
ALTER TABLE "BudgetProfile" ADD COLUMN     "needsPct" DECIMAL(5,4) NOT NULL DEFAULT 0.5,
ADD COLUMN     "savingsPct" DECIMAL(5,4) NOT NULL DEFAULT 0.2,
ADD COLUMN     "wantsPct" DECIMAL(5,4) NOT NULL DEFAULT 0.3;

-- AlterTable
ALTER TABLE "Category" ADD COLUMN     "parentId" TEXT,
ADD COLUMN     "sortOrder" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "CategoryMapping" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "categoryId" TEXT NOT NULL,
    "plaidDetail" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CategoryMapping_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CategoryMapping_categoryId_idx" ON "CategoryMapping"("categoryId");

-- CreateIndex
CREATE UNIQUE INDEX "CategoryMapping_userId_plaidDetail_key" ON "CategoryMapping"("userId", "plaidDetail");

-- CreateIndex
CREATE INDEX "Category_userId_parentId_idx" ON "Category"("userId", "parentId");

-- AddForeignKey
ALTER TABLE "Category" ADD CONSTRAINT "Category_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "Category"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CategoryMapping" ADD CONSTRAINT "CategoryMapping_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "Category"("id") ON DELETE CASCADE ON UPDATE CASCADE;
