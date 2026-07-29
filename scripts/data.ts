/**
 * Snapshot and restore banking data so development never re-hits Plaid.
 *
 *   npm run data:export -- fixtures/mine.json     save the current DB
 *   npm run data:import -- fixtures/mine.json     load it into a fresh DB
 *   npm run data:generate -- fixtures/demo.json   build a realistic fake set
 *
 * Import and generate attach to the signed-in user's first Plaid item, or
 * create a stand-in item and account if there isn't one, so neither needs a
 * live Plaid connection.
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();

type Fixture = {
  exportedAt: string;
  accounts: {
    plaidAccountId: string;
    name: string;
    officialName: string | null;
    mask: string | null;
    type: string;
    subtype: string | null;
    currentBalance: number | null;
    availableBalance: number | null;
    isoCurrencyCode: string | null;
  }[];
  transactions: {
    plaidTransactionId: string;
    accountRef: string;
    name: string;
    merchantName: string | null;
    amount: number;
    date: string;
    pending: boolean;
    plaidCategoryPrimary: string | null;
    plaidCategoryDetail: string | null;
    description: string | null;
  }[];
};

async function firstUser() {
  const user = await db.user.findFirst({ orderBy: { createdAt: "asc" } });
  if (!user) throw new Error("No user in the database — sign up first.");
  return user;
}

async function exportData(path: string) {
  const user = await firstUser();
  const accounts = await db.bankAccount.findMany({
    where: { plaidItem: { userId: user.id } },
    orderBy: { name: "asc" },
  });
  const transactions = await db.transaction.findMany({
    where: { userId: user.id },
    orderBy: { date: "asc" },
    include: { bankAccount: { select: { plaidAccountId: true } } },
  });

  const fixture: Fixture = {
    exportedAt: new Date().toISOString(),
    accounts: accounts.map((a) => ({
      plaidAccountId: a.plaidAccountId,
      name: a.name,
      officialName: a.officialName,
      mask: a.mask,
      type: a.type,
      subtype: a.subtype,
      currentBalance: a.currentBalance != null ? Number(a.currentBalance) : null,
      availableBalance: a.availableBalance != null ? Number(a.availableBalance) : null,
      isoCurrencyCode: a.isoCurrencyCode,
    })),
    transactions: transactions.map((t) => ({
      plaidTransactionId: t.plaidTransactionId,
      accountRef: t.bankAccount.plaidAccountId,
      name: t.name,
      merchantName: t.merchantName,
      amount: Number(t.amount),
      date: t.date.toISOString().slice(0, 10),
      pending: t.pending,
      plaidCategoryPrimary: t.plaidCategoryPrimary,
      plaidCategoryDetail: t.plaidCategoryDetail,
      description: t.description,
    })),
  };

  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(fixture, null, 2));
  console.log(
    `Wrote ${fixture.accounts.length} accounts and ${fixture.transactions.length} transactions to ${path}`
  );
}

/** An item/account to hang imported transactions off when Plaid isn't involved. */
async function ensureLocalItem(userId: string) {
  const existing = await db.plaidItem.findFirst({ where: { userId } });
  if (existing) return existing;
  return db.plaidItem.create({
    data: {
      userId,
      plaidItemId: `local-fixture-${userId}`,
      accessToken: "local-fixture",
      institutionName: "Local fixture",
    },
  });
}

async function importData(path: string) {
  const fixture: Fixture = JSON.parse(readFileSync(path, "utf8"));
  const user = await firstUser();
  const item = await ensureLocalItem(user.id);

  const accountIds = new Map<string, string>();
  for (const a of fixture.accounts) {
    const account = await db.bankAccount.upsert({
      where: { plaidAccountId: a.plaidAccountId },
      update: { currentBalance: a.currentBalance, availableBalance: a.availableBalance },
      create: {
        plaidItemId: item.id,
        plaidAccountId: a.plaidAccountId,
        name: a.name,
        officialName: a.officialName,
        mask: a.mask,
        type: a.type,
        subtype: a.subtype,
        currentBalance: a.currentBalance,
        availableBalance: a.availableBalance,
        isoCurrencyCode: a.isoCurrencyCode,
      },
    });
    accountIds.set(a.plaidAccountId, account.id);
  }

  let written = 0;
  for (const t of fixture.transactions) {
    const bankAccountId = accountIds.get(t.accountRef);
    if (!bankAccountId) continue;
    await db.transaction.upsert({
      where: { plaidTransactionId: t.plaidTransactionId },
      update: {},
      create: {
        plaidTransactionId: t.plaidTransactionId,
        bankAccountId,
        userId: user.id,
        name: t.name,
        merchantName: t.merchantName,
        amount: t.amount,
        date: new Date(`${t.date}T00:00:00Z`),
        pending: t.pending,
        plaidCategoryPrimary: t.plaidCategoryPrimary,
        plaidCategoryDetail: t.plaidCategoryDetail,
        description: t.description,
      },
    });
    written += 1;
  }
  console.log(`Imported ${fixture.accounts.length} accounts and ${written} transactions.`);
}

/* ------------------------------------------------- realistic fake data --- */

type Recipe = {
  merchants: string[];
  primary: string;
  detail: string;
  /** Roughly how many times a month this happens. */
  perMonth: number;
  min: number;
  max: number;
};

const RECIPES: Recipe[] = [
  { merchants: ["Loblaws", "No Frills", "Metro", "Sobeys"], primary: "FOOD_AND_DRINK", detail: "FOOD_AND_DRINK_GROCERIES", perMonth: 5, min: 28, max: 145 },
  { merchants: ["Tim Hortons", "Starbucks", "Second Cup"], primary: "FOOD_AND_DRINK", detail: "FOOD_AND_DRINK_COFFEE", perMonth: 9, min: 3, max: 12 },
  { merchants: ["A&W", "Osmow's", "Pizza Pizza"], primary: "FOOD_AND_DRINK", detail: "FOOD_AND_DRINK_FAST_FOOD", perMonth: 4, min: 9, max: 32 },
  { merchants: ["The Local", "Bar Volo"], primary: "FOOD_AND_DRINK", detail: "FOOD_AND_DRINK_RESTAURANT", perMonth: 3, min: 24, max: 90 },
  { merchants: ["Presto", "TTC"], primary: "TRANSPORTATION", detail: "TRANSPORTATION_PUBLIC_TRANSIT", perMonth: 6, min: 3.35, max: 12 },
  { merchants: ["Uber", "Lyft"], primary: "TRANSPORTATION", detail: "TRANSPORTATION_TAXIS_AND_RIDE_SHARES", perMonth: 3, min: 11, max: 38 },
  { merchants: ["Petro-Canada", "Shell"], primary: "TRANSPORTATION", detail: "TRANSPORTATION_GAS", perMonth: 2, min: 45, max: 92 },
  { merchants: ["Rogers", "Bell"], primary: "RENT_AND_UTILITIES", detail: "RENT_AND_UTILITIES_INTERNET_AND_CABLE", perMonth: 1, min: 79, max: 89 },
  { merchants: ["Toronto Hydro"], primary: "RENT_AND_UTILITIES", detail: "RENT_AND_UTILITIES_GAS_AND_ELECTRICITY", perMonth: 1, min: 48, max: 130 },
  { merchants: ["Landlord"], primary: "RENT_AND_UTILITIES", detail: "RENT_AND_UTILITIES_RENT", perMonth: 1, min: 1650, max: 1650 },
  { merchants: ["Netflix", "Spotify", "Crave"], primary: "ENTERTAINMENT", detail: "ENTERTAINMENT_STREAMING_SERVICES", perMonth: 2, min: 11, max: 23 },
  { merchants: ["Cineplex"], primary: "ENTERTAINMENT", detail: "ENTERTAINMENT_MOVIES_AND_DVDS", perMonth: 1, min: 14, max: 46 },
  { merchants: ["Steam", "Nintendo"], primary: "ENTERTAINMENT", detail: "ENTERTAINMENT_VIDEO_GAMES", perMonth: 1, min: 8, max: 70 },
  { merchants: ["Shoppers Drug Mart"], primary: "PERSONAL_CARE", detail: "PERSONAL_CARE_PHARMACIES_AND_SUPPLEMENTS", perMonth: 2, min: 12, max: 65 },
  { merchants: ["GoodLife Fitness"], primary: "PERSONAL_CARE", detail: "PERSONAL_CARE_GYMS_AND_FITNESS_CENTERS", perMonth: 1, min: 45, max: 45 },
  { merchants: ["Amazon", "Canadian Tire", "Winners"], primary: "GENERAL_MERCHANDISE", detail: "GENERAL_MERCHANDISE_ONLINE_MARKETPLACES", perMonth: 4, min: 14, max: 130 },
  { merchants: ["Indigo"], primary: "GENERAL_MERCHANDISE", detail: "GENERAL_MERCHANDISE_BOOKSTORES_AND_NEWS", perMonth: 1, min: 15, max: 48 },
  { merchants: ["PetSmart", "Global Pet Foods"], primary: "GENERAL_MERCHANDISE", detail: "GENERAL_MERCHANDISE_PET_SUPPLIES", perMonth: 2, min: 22, max: 88 },
  { merchants: ["Dr. Chen Dental"], primary: "MEDICAL", detail: "MEDICAL_DENTAL_CARE", perMonth: 0.3, min: 90, max: 320 },
  { merchants: ["Home Depot", "Rona"], primary: "HOME_IMPROVEMENT", detail: "HOME_IMPROVEMENT_HARDWARE", perMonth: 1, min: 18, max: 140 },
  { merchants: ["Air Canada", "Porter"], primary: "TRAVEL", detail: "TRAVEL_FLIGHTS", perMonth: 0.2, min: 220, max: 640 },
  { merchants: ["TD Visa"], primary: "LOAN_PAYMENTS", detail: "LOAN_PAYMENTS_CREDIT_CARD_PAYMENT", perMonth: 1, min: 250, max: 700 },
  { merchants: ["Monthly transfer"], primary: "TRANSFER_OUT", detail: "TRANSFER_OUT_SAVINGS", perMonth: 1, min: 400, max: 700 },
];

/** Deterministic PRNG so a given seed always yields the same dataset. */
function rng(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    return s / 0x7fffffff;
  };
}

function generate(path: string, months = 14, seed = 42) {
  const rand = rng(seed);
  const pick = <T,>(xs: T[]) => xs[Math.floor(rand() * xs.length)];
  const money = (min: number, max: number) => Math.round((min + rand() * (max - min)) * 100) / 100;

  const account = {
    plaidAccountId: "fixture-chequing",
    name: "Everyday Chequing",
    officialName: "Everyday Chequing Account",
    mask: "4021",
    type: "depository",
    subtype: "checking",
    currentBalance: 3120.44,
    availableBalance: 3120.44,
    isoCurrencyCode: "CAD",
  };

  const transactions: Fixture["transactions"] = [];
  const today = new Date();
  let n = 0;

  for (let back = months - 1; back >= 0; back--) {
    const cursor = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - back, 1));
    const year = cursor.getUTCFullYear();
    const month = cursor.getUTCMonth();
    const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
    const lastDay =
      back === 0 ? Math.min(today.getUTCDate(), daysInMonth) : daysInMonth;

    // Salary twice a month
    for (const day of [15, 30]) {
      if (day > lastDay) continue;
      transactions.push({
        plaidTransactionId: `fixture-pay-${year}-${month}-${day}`,
        accountRef: account.plaidAccountId,
        name: "PAYROLL DEPOSIT",
        merchantName: "Employer",
        amount: -money(1850, 1950),
        date: `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`,
        pending: false,
        plaidCategoryPrimary: "INCOME",
        plaidCategoryDetail: "INCOME_WAGES",
        description: null,
      });
    }

    for (const recipe of RECIPES) {
      // Fractional rates become an occasional month rather than every month
      const times =
        recipe.perMonth >= 1
          ? Math.max(1, Math.round(recipe.perMonth * (0.7 + rand() * 0.6)))
          : rand() < recipe.perMonth
            ? 1
            : 0;
      for (let i = 0; i < times; i++) {
        const day = Math.min(1 + Math.floor(rand() * daysInMonth), lastDay);
        if (day < 1) continue;
        transactions.push({
          plaidTransactionId: `fixture-${n++}`,
          accountRef: account.plaidAccountId,
          name: pick(recipe.merchants),
          merchantName: pick(recipe.merchants),
          amount: money(recipe.min, recipe.max),
          date: `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`,
          pending: false,
          plaidCategoryPrimary: recipe.primary,
          plaidCategoryDetail: recipe.detail,
          description: null,
        });
      }
    }
  }

  transactions.sort((a, b) => (a.date < b.date ? -1 : 1));
  const fixture: Fixture = {
    exportedAt: new Date().toISOString(),
    accounts: [account],
    transactions,
  };
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(fixture, null, 2));
  console.log(`Generated ${transactions.length} transactions across ${months} months → ${path}`);
}

async function main() {
  const [command, pathArg] = process.argv.slice(2);
  const path = pathArg ?? "fixtures/data.json";
  if (command === "export") await exportData(path);
  else if (command === "import") await importData(path);
  else if (command === "generate") generate(path);
  else {
    console.error("Usage: data.ts <export|import|generate> [path]");
    process.exitCode = 1;
  }
  await db.$disconnect();
}

main().catch(async (error) => {
  console.error(error);
  await db.$disconnect();
  process.exit(1);
});
