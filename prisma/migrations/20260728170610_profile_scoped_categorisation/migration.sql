-- Move group and nesting from Category onto BudgetCategory so each profile
-- can hold its own categorisation.
ALTER TABLE "BudgetCategory"
  ADD COLUMN "group" "BudgetGroup" NOT NULL DEFAULT 'OTHER',
  ADD COLUMN "parentCategoryId" TEXT,
  ADD COLUMN "sortOrder" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "BudgetCategory" ALTER COLUMN "monthlyLimit" SET DEFAULT 0;

-- Carry each category's existing placement into every profile that holds it
UPDATE "BudgetCategory" bc
SET "group" = c."group", "parentCategoryId" = c."parentId"
FROM "Category" c
WHERE c.id = bc."categoryId";

ALTER TABLE "Category" DROP CONSTRAINT "Category_parentId_fkey";
DROP INDEX "Category_userId_parentId_idx";
ALTER TABLE "Category" DROP COLUMN "group", DROP COLUMN "parentId", DROP COLUMN "sortOrder";

CREATE INDEX "BudgetCategory_budgetProfileId_group_idx" ON "BudgetCategory"("budgetProfileId", "group");
ALTER TABLE "BudgetCategory" ADD CONSTRAINT "BudgetCategory_parentCategoryId_fkey"
  FOREIGN KEY ("parentCategoryId") REFERENCES "Category"("id") ON DELETE SET NULL ON UPDATE CASCADE;
