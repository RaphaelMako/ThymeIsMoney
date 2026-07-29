<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

# Thyme — project orientation

Locally-hosted budgeting app. See `README.md` for what it does and how to run
it. Notes below are the things that aren't obvious from reading the code.

## Setup for a working session

```bash
docker compose up -d      # Postgres must be running or every page 500s
npm run dev
```

Test login: `mako@test.local` / `thyme-test-1234`. The dev database holds a
generated fixture (`fixtures/demo.json`), not Plaid sandbox data.

After changing `prisma/schema.prisma`, **restart the dev server** — it caches the
generated client and will otherwise query dropped columns.

## Conventions that matter

- **Plaid's amount sign:** positive = money out, negative = money in. Almost
  every query filters `amount: { gt: 0 }` to mean "spending".
- **Money in the DB is `Decimal`** — always `Number(...)` it before arithmetic.
- **Dates are `@db.Date`.** Format with `timeZone: "UTC"` or they render a day
  early. Month keys are `YYYY-MM` strings throughout.
- **Averages divide by the observation window** (all months with any activity),
  not just months a category appears in. Changing this desyncs figures between
  the dashboard, the budget page and the category modal.
- **Budget scoping:** every query feeding a budget or spending number goes
  through `budgetedTransactionsWhere()` in `src/lib/budgetScope.ts`, which
  excludes accounts the user unticked. Add new spending queries there too.

## Architecture

- **Categories vs placement.** `Category` is the canonical list (name + Plaid
  mappings). *Where* a category sits — group, parent, limit, rollover — lives on
  `BudgetCategory`, i.e. per profile, so profiles can categorise differently.
  Every profile holds a row for every category; unplaced ones sit in `OTHER`.
- **Transactions resolve to categories via `CategoryMapping`** on Plaid's
  *detailed* category, computed at query time rather than stored on the row, so
  remapping never needs a backfill.
- **Categories seed from `src/lib/plaidTaxonomy.ts`** (generated from
  `src/data/plaid-pfc-taxonomy.csv`), not from observed spending.
- **Editing lives at `/budget/setup`**, tabbed via `?tab=categories|amounts|settings`
  and `?category=<id>`. `/budget` is read-only and links into it.

## Where things are

| Area | Files |
| --- | --- |
| Budget page data | `src/lib/budgetPage.ts` |
| Rollover maths | `src/lib/rollover.ts` (pure, unit-testable) |
| Insights, comparisons | `src/lib/insights.ts`, `src/lib/budgetInsights.ts` |
| Category modal | `src/components/CategoryModal.tsx`, `CategoryViews.tsx` |
| Budget UI | `src/components/budget/` |
| Plaid sync | `src/app/api/plaid/sync/route.ts` |

## Known gaps

- Drag-and-drop on `/budget/setup` has only been verified by reading the DOM —
  browser automation can't synthesise HTML5 drag events. Check it by hand.
- `.text-inset` uses an SVG filter on HTML text; Safari doesn't support that and
  degrades to flat colour. Render as SVG `<text>` if Safari matters.
- One deposit can't be split across several expenses — a repayment offsets
  exactly one transaction.
- Receipts/attachments have a schema and a UI column but no upload flow.
