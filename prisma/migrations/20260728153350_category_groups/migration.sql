-- AlterTable
ALTER TABLE "BudgetCategory" DROP COLUMN "group";

-- AlterTable
ALTER TABLE "Category" ADD COLUMN     "group" "BudgetGroup" NOT NULL DEFAULT 'NEEDS';

