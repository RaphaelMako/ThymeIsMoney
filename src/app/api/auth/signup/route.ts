import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { db, isDatabaseOffline } from "@/lib/db";
import { DATABASE_OFFLINE_MESSAGE } from "@/lib/offline";

export async function POST(req: Request) {
  try {
    const { email, password, name } = await req.json();

    if (typeof email !== "string" || !email.includes("@")) {
      return NextResponse.json({ error: "A valid email is required." }, { status: 400 });
    }
    if (typeof password !== "string" || password.length < 8) {
      return NextResponse.json({ error: "Password must be at least 8 characters." }, { status: 400 });
    }

    const existing = await db.user.findUnique({ where: { email } });
    if (existing) {
      return NextResponse.json({ error: "An account with that email already exists." }, { status: 409 });
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const user = await db.user.create({
      data: { email, passwordHash, name: typeof name === "string" ? name : null },
    });

    return NextResponse.json({ id: user.id, email: user.email }, { status: 201 });
  } catch (error) {
    if (isDatabaseOffline(error)) {
      return NextResponse.json({ error: DATABASE_OFFLINE_MESSAGE }, { status: 503 });
    }
    console.error("Signup error:", error);
    return NextResponse.json({ error: "A server error occurred." }, { status: 500 });
  }
}
