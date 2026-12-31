<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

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
  the dashboard, the budget page and the category modal. In a category's first
  month the average is that month's own spending.
- **The dashboard uses the user's own categories, groups and split**, through
  `loadBudgetPage()`. Don't group its figures by Plaid's primary category.
- **Text sizes `xs` to `xl` are 2px above Tailwind's defaults**, set in
  `globals.css`. Section headings use `SECTION_TITLE`.
- **Group colours differ by page on purpose:** `DASHBOARD_GROUP_COLORS` on the
  dashboard, `GROUP_META` everywhere else, both from the Figma design.
- **Dark mode is `data-theme` on `<html>`**, set by `src/lib/colorMode.ts`. It
  works by overriding the colour variables in `globals.css`, with the grey scale
  flipped, so most components need no `dark:` classes. Use `bg-background` for a
  page, `bg-surface` for anything raised off it and `text-foreground` for black
  text, never `bg-white` or `text-black`. Chart and inline colours go through
  `src/lib/theme.ts`; don't write hexes in components.
- **Spending figures come from `loadSpending()`** in `src/lib/spending.ts`, which
  nets off refunds and repayments and skips double-counted card payments. Don't
  sum `Transaction.amount` directly.
- **Run `npm test` after touching budget maths.** Tests sit next to the code as
  `*.test.ts` and must stay free of a database.
- **Browser code syncs through `runSync()`** in `src/lib/syncClient.ts`, which
  feeds the bank banner (`BankStatus.tsx`).
- **Plaid access tokens are encrypted.** Go through `src/lib/tokenCrypto.ts`.
- **A disconnected bank keeps its row with an empty access token** (`DISCONNECTED`
  in `src/lib/bankAccounts.ts`). Skip those before calling Plaid.
- **Real data lives in a separate private copy** on the same Mac
  (`docs/private-setup.md`): `~/Documents/ThymePrivate`, the `thyme-private-db`
  container, ports 5433 and 3100. It is off limits, however it's reached. Work only
  on the demo copy, never run the private commands in `scripts/thyme.sh`, and never
  loosen or work around the hook that blocks it.
- **Budget scoping:** every other query feeding a budget or spending number goes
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
- **The user's own choice beats Plaid's category**, in the order one transaction
  (`Transaction.categoryId`), then its store (`MerchantCategory`), then the
  mapping. `chosenCategory()` in `src/lib/categoryRules.ts` decides, also at
  query time. Use `SpendingEntry.categoryId` or `categoryPath()`, never the
  mapping alone.
- **Repeating charges are worked out on each visit** from `loadSpending()` by
  `findRecurring()`, not stored and not from Plaid's paid add-on. Only the ones
  the user hid are saved (`RecurringDismissal`).
- **Categories seed from `src/lib/plaidTaxonomy.ts`** (generated from
  `src/data/plaid-pfc-taxonomy.csv`), not from observed spending.
- **Editing lives at `/budget/setup`**, tabbed via `?tab=categories|amounts|settings`
  and `?category=<id>`. `/budget` is read-only and links into it.

## Where things are

| Area | Files |
| --- | --- |
| Category comparison figures | `src/lib/comparison.ts` |
| Budget page data | `src/lib/budgetPage.ts` |
| Remembered stores | `src/lib/categoryRules.ts`, `CategoryPicker.tsx` |
| Projected month, upcoming items | `src/lib/projection.ts` (pure), `src/lib/upcoming.ts`, `ProjectedMonth.tsx` |
| Bills and subscriptions | `src/lib/recurring.ts` (pure), `src/app/bills/`, `BillsClient.tsx` |
| What counts as spending | `src/lib/spending.ts`, `src/lib/refunds.ts` |
| Rollover maths | `src/lib/rollover.ts` (pure, unit-testable) |
| Insights, comparisons | `src/lib/insights.ts`, `src/lib/budgetInsights.ts` |
| Category modal | `src/components/CategoryModal.tsx`, `CategoryViews.tsx` |
| Budget UI | `src/components/budget/` |
| Plaid sync | `src/app/api/plaid/sync/route.ts` |

## To do

- Make the red "!" in Category Comparison clickable: it should open the budget
  setup page so the category can be given a budget. The setup page already takes
  `?tab=amounts&category=<id>`; the marker is `NeedsBudget` in
  `CategoryComparisonChart.tsx`.

## Known gaps

- Drag-and-drop on `/budget/setup` has only been verified by reading the DOM —
  browser automation can't synthesise HTML5 drag events. Check it by hand.
- `.text-inset` uses an SVG filter on HTML text; Safari doesn't support that and
  degrades to flat colour. Render as SVG `<text>` if Safari matters.
- One deposit can't be split across several expenses — a repayment offsets
  exactly one transaction.
- Receipts/attachments have a schema and a UI column but no upload flow.

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
