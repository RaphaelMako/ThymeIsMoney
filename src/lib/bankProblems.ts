/** A linked bank whose last sync failed. */
export type BankProblem = {
  itemId: string;
  bank: string;
  /** True when only signing in to the bank again will fix it. */
  reconnect: boolean;
};

const RECONNECT_CODES = new Set(["ITEM_LOGIN_REQUIRED", "ACCESS_NOT_GRANTED"]);

export const needsReconnect = (code: string | null): boolean =>
  code !== null && RECONNECT_CODES.has(code);
