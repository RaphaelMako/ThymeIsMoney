import { Configuration, PlaidApi, PlaidEnvironments } from "plaid";

const env = process.env.PLAID_ENV ?? "sandbox";

const configuration = new Configuration({
  basePath: PlaidEnvironments[env],
  baseOptions: {
    headers: {
      "PLAID-CLIENT-ID": process.env.PLAID_CLIENT_ID,
      "PLAID-SECRET": process.env.PLAID_SECRET,
      "Plaid-Version": "2020-09-14",
    },
  },
});

export const plaidClient = new PlaidApi(configuration);

type PlaidFailure = { response?: { data?: { error_code?: string; error_message?: string } } };

export function plaidErrorCode(error: unknown): string | undefined {
  return (error as PlaidFailure)?.response?.data?.error_code;
}

/** Plaid's request errors carry the access token and secret, so log only the gist. */
export function plaidErrorSummary(error: unknown): unknown {
  const data = (error as PlaidFailure)?.response?.data;
  if (data) return `${data.error_code}: ${data.error_message}`;
  return error instanceof Error ? error.message : error;
}
