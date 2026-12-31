import NextAuth, { CredentialsSignin } from "next-auth";
import type { Provider } from "next-auth/providers";
import Credentials from "next-auth/providers/credentials";
import Google from "next-auth/providers/google";
import { PrismaAdapter } from "@auth/prisma-adapter";
import bcrypt from "bcryptjs";
import { db, isDatabaseOffline } from "./db";
import { DATABASE_OFFLINE } from "./offline";

/** Lets the login page tell "wrong password" from "database is off". */
class DatabaseOfflineError extends CredentialsSignin {
  code = DATABASE_OFFLINE;
}

const providers: Provider[] = [
  Credentials({
    name: "Email and password",
    credentials: {
      email: { label: "Email", type: "email" },
      password: { label: "Password", type: "password" },
    },
    async authorize(credentials) {
      const email = credentials?.email as string | undefined;
      const password = credentials?.password as string | undefined;
      if (!email || !password) return null;

      const user = await db.user.findUnique({ where: { email } }).catch((error) => {
        throw isDatabaseOffline(error) ? new DatabaseOfflineError() : error;
      });
      if (!user?.passwordHash) return null;

      const valid = await bcrypt.compare(password, user.passwordHash);
      if (!valid) return null;

      return { id: user.id, email: user.email, name: user.name, image: user.image };
    },
  }),
];

if (process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET) {
  providers.push(Google);
}

// Browsers share cookies between ports, so without its own names the private copy
// and the demo copy would sign each other out.
const cookies =
  process.env.THYME_COPY === "private"
    ? {
        sessionToken: { name: "thyme-private.session-token" },
        csrfToken: { name: "thyme-private.csrf-token" },
        callbackUrl: { name: "thyme-private.callback-url" },
      }
    : undefined;

export const { handlers, auth, signIn, signOut } = NextAuth({
  adapter: PrismaAdapter(db),
  session: { strategy: "jwt" },
  cookies,
  providers,
  pages: {
    signIn: "/login",
  },
  callbacks: {
    jwt({ token, user }) {
      if (user?.id) token.id = user.id;
      return token;
    },
    session({ session, token }) {
      if (token.id) session.user.id = token.id as string;
      return session;
    },
  },
});

/** Returns the signed-in user's id, or null. */
export async function getCurrentUserId(): Promise<string | null> {
  const session = await auth();
  return session?.user?.id ?? null;
}
