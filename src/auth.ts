import NextAuth from "next-auth";
import Google from "next-auth/providers/google";
import { eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";

declare module "next-auth" {
  interface Session {
    user: { id: string; name?: string | null; email?: string | null; image?: string | null };
    // When the person last signed in with Google. A fresh sign-in lets them reset a forgotten PIN.
    signedInAt?: number;
  }
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  providers: [Google],
  session: { strategy: "jwt" },
  pages: { signIn: "/" },
  callbacks: {
    async jwt({ token, profile }) {
      // First sign-in: make sure the person has a row, and keep its id in the token.
      if (profile?.email) {
        const email = profile.email.toLowerCase();
        const rows = await db()
          .insert(schema.users)
          .values({ email, name: profile.name ?? null, image: (profile.picture as string | undefined) ?? null })
          .onConflictDoUpdate({ target: schema.users.email, set: { name: profile.name ?? null } })
          .returning({ id: schema.users.id });
        token.uid = rows[0].id;
        token.signedInAt = Date.now();
      }
      if (!token.uid && token.email) {
        const u = await db().query.users.findFirst({ where: eq(schema.users.email, token.email.toLowerCase()) });
        if (u) token.uid = u.id;
      }
      return token;
    },
    session({ session, token }) {
      if (token.uid) session.user.id = token.uid as string;
      if (typeof token.signedInAt === "number") session.signedInAt = token.signedInAt;
      return session;
    },
  },
});

export async function requireUserId() {
  const session = await auth();
  return session?.user?.id ?? null;
}
