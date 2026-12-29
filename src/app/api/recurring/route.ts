import { NextResponse } from "next/server";
import { getCurrentUserId } from "@/lib/auth";
import { db } from "@/lib/db";

/** Hide a repeating charge that isn't a bill, or bring it back. */
export async function POST(req: Request) {
  const userId = await getCurrentUserId();
  if (!userId) return NextResponse.json({ error: "Not signed in." }, { status: 401 });

  try {
    const { key, dismissed } = (await req.json()) as Record<string, unknown>;
    if (typeof key !== "string" || !key || key.length > 300 || typeof dismissed !== "boolean") {
      return NextResponse.json({ error: "Invalid request." }, { status: 400 });
    }
    if (dismissed) {
      await db.recurringDismissal.upsert({
        where: { userId_key: { userId, key } },
        update: {},
        create: { userId, key },
      });
    } else {
      await db.recurringDismissal.deleteMany({ where: { userId, key } });
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Error updating a repeating charge:", error);
    return NextResponse.json({ error: "A server error occurred." }, { status: 500 });
  }
}
