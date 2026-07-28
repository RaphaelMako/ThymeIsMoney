-- Added on its own: Postgres won't let a new enum value be used in the same
-- transaction that introduces it.
ALTER TYPE "BudgetGroup" ADD VALUE IF NOT EXISTS 'OTHER';
