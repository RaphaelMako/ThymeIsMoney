import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

/**
 * Plaid access tokens are encrypted before they reach the database, with a key
 * that lives only in `.env`. A copy of the database alone can't be used to
 * read someone's bank data from Plaid.
 *
 * Stored form: enc:v1:<iv>:<auth tag>:<ciphertext>, each part base64.
 */
const PREFIX = "enc:v1:";

function key(): Buffer {
  const value = Buffer.from(process.env.TOKEN_ENCRYPTION_KEY ?? "", "base64");
  if (value.length !== 32) {
    throw new Error(
      "TOKEN_ENCRYPTION_KEY must be 32 bytes, base64 encoded. Create one with: openssl rand -base64 32"
    );
  }
  return value;
}

/** Throws when the key is missing or malformed. */
export function assertTokenKey(): void {
  key();
}

export const isEncrypted = (stored: string): boolean => stored.startsWith(PREFIX);

export function encryptToken(token: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const body = Buffer.concat([cipher.update(token, "utf8"), cipher.final()]);
  return PREFIX + [iv, cipher.getAuthTag(), body].map((b) => b.toString("base64")).join(":");
}

/** Tokens saved before encryption existed are returned as they are. */
export function decryptToken(stored: string): string {
  if (!isEncrypted(stored)) return stored;
  const [iv, tag, body] = stored
    .slice(PREFIX.length)
    .split(":")
    .map((part) => Buffer.from(part, "base64"));
  const decipher = createDecipheriv("aes-256-gcm", key(), iv, { authTagLength: 16 });
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(body), decipher.final()]).toString("utf8");
}
