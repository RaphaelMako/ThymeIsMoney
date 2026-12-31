# Thyme

A budgeting and personal-finance app that runs entirely on your own machine.

Thyme connects to your bank through [Plaid](https://plaid.com), pulls your
accounts and transactions into a local Postgres database, and turns them into a
budget you actually control — categories you organise yourself, a 50/30/20 split
you can drag, and charts that show where the money went.

**Nothing leaves your computer.** The database runs in a local Docker container,
uploaded receipts are written to local disk, and the only outbound calls are to
Plaid to fetch your own transactions. There is no Thyme server, no analytics, and
no third party receiving your financial data.

## What it does

**Dashboard** — net worth across every account (liabilities subtracted), a
balance-over-time chart with weekly/monthly/YTD/all-time ranges, recent expenses
with a "spending vs usual" comparison, over/under-spending category bubbles, a
category comparison chart, this month's spending, and links into past months.

**Budget** — a hero comparing spend against budget for Needs, Wants, Savings and
the total; the 50/30/20 explainer; your split; a category breakdown with nesting
and rollover; a visualizer plotting each category as a percentage of its budget
over time; rule-based insights; and extra views (heatmap, over/under ranking, top
merchants, group pace).

**Budget setup** (`/budget/setup`) — everything editable lives here, in three
tabs: drag categories between groups and onto each other to nest them, set
per-category amounts and rollover rules, and configure income, the split and
where unplanned income goes.

**Bills & subscriptions** (`/bills`) — charges Thyme found repeating in your
transactions, what's due next, the monthly total, price changes, and ones that
have probably ended. Hide anything that isn't a bill.

**Projected spending** — a dashboard graph carrying this month or next forward
with your bills, everyday spending and anything you've planned, plus what's free
to spend. The Category Comparison and Budget sections can also include what's
still to come.

**Category detail** — click any category for a modal with six views (bars,
cumulative, month-by-month, merchants, daily, projection) and a transaction list
filterable by this month, 6 months, YTD, 1 year or all time.

### Notable behaviours

- **Category profiles.** Categorisation belongs to a profile, so you can keep
  several competing budgets — Uber as a Want in one, nested under Transportation
  in Needs in another — and switch between them.
- **Remembered stores.** Change a transaction's category from any spending table
  and Thyme files that store's past and future transactions the same way. You can
  also change just the one, or undo either.
- **Rollover.** Opt in per category and an unspent surplus raises next month's
  limit while an overspend eats into it, with an optional cap, an expiry for
  untouched balances, and a manual reset.
- **Windfalls.** Income beyond your declared take-home is detected and routed to
  extra savings, a group, or a named category.
- **Repayments.** Attach an incoming deposit to the expense it offsets, so a
  group purchase only counts your share.
- **Refunds.** A refund comes off the purchase it reverses when Thyme can match
  them, and otherwise off its category in the month it arrives.
- **Card payments.** Paying off a credit card doesn't count as spending while a
  card is in your budget, since its purchases already do.
- **Automatic sync.** Banks sync when you open Thyme and about hourly while it
  stays open, accounts included. A banner appears when a bank needs you to sign
  in again.
- **Adding accounts.** To share an account you opened later, use **Add or remove
  accounts** under Accounts on the dashboard.
- **Disconnecting a bank.** Under Accounts, **Disconnect** ends the connection at
  Plaid, and its monthly fee. You choose whether to keep its past transactions.
- **Account selection.** Untick an account and its transactions stop counting
  toward budgets and spending, while its balance still counts toward net worth.
- **Savings reads the right way round.** Beating a savings target is good, so it
  shows green when you exceed it, not red.

## Requirements

- Node 20+
- Docker (for Postgres)
- A Plaid account for [API keys](https://dashboard.plaid.com/team/keys)

## Getting started

```bash
npm install
docker compose up -d          # Postgres on localhost:5432
npx prisma migrate deploy     # create the schema
npm run dev                   # http://localhost:3000
```

Create a `.env` with:

```bash
DATABASE_URL="postgresql://thyme:thyme@localhost:5432/thyme"
AUTH_SECRET="<openssl rand -base64 32>"
TOKEN_ENCRYPTION_KEY="<openssl rand -base64 32>"
PLAID_CLIENT_ID="..."
PLAID_SECRET="..."
PLAID_ENV="sandbox"
```

`TOKEN_ENCRYPTION_KEY` encrypts the Plaid access tokens in the database. Keep a
copy somewhere safe: without it, every bank has to be linked again.

Sign up at `/login`, then click **Link a bank account**. In sandbox, any
institution accepts `user_good` / `pass_good` (MFA code `1234`).

## Using it with your real accounts

[docs/private-setup.md](docs/private-setup.md) sets up a private copy with real data
beside a demo copy for development, and explains what keeps Claude out of it.

## Tests

```bash
npm test    # budget, refund and rollover maths; needs no database
```

## Working without Plaid

Development doesn't need to keep hitting Plaid. Transactions sync with a stored
cursor, so repeat syncs only fetch what changed — and for a database reset there
are fixtures:

```bash
npm run data:export -- fixtures/mine.json      # snapshot the current database
npm run data:import -- fixtures/mine.json      # restore into a fresh database
npm run data:generate -- fixtures/demo.json    # build a realistic fake dataset
```

`data:generate` produces ~750 transactions over 14 months with varied merchants
and plausible amounts — far closer to real spending than Plaid's sandbox, which
repeats a handful of identical large charges. `data:import` creates a stand-in
local account if no Plaid connection exists, so it works on an empty database.

> **Careful:** `fixtures/` is committed. `fixtures/demo.json` is synthetic and
> safe, but add any snapshot of your real bank data to `.gitignore` before
> exporting it.

## Stack

Next.js 16 (App Router) · TypeScript · Tailwind v4 · Prisma + Postgres ·
Auth.js · Recharts · Plaid

## Licence

MIT — see [LICENSE](LICENSE).
