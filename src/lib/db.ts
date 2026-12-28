import { Prisma, PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const db = globalForPrisma.prisma ?? new PrismaClient();

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = db;

/** True when Postgres can't be reached, as opposed to a query going wrong. */
export function isDatabaseOffline(error: unknown): boolean {
  if (error instanceof Prisma.PrismaClientInitializationError) return true;
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    // Can't reach the server, timed out reaching it, or it closed the connection
    ["P1001", "P1002", "P1017"].includes(error.code)
  );
}
