import NextAuth, { type DefaultSession } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { loginSchema, type SessionUser, type UserRole } from "@/lib/schemas/auth";
import { authenticateCredentials } from "@/server/domain/auth/service";

declare module "next-auth" {
  interface Session {
    user: SessionUser & {
      credentialRevision: string;
    } & DefaultSession["user"];
  }
  interface User {
    id: string;
    name: string;
    role: UserRole;
    must_change_password: boolean;
    credentialRevision: string;
  }
}

function extractClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = request.headers.get("x-real-ip")?.trim();
  return realIp || "127.0.0.1";
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  session: {
    strategy: "jwt",
    maxAge: 10 * 60 * 60, // 10 horas (turno laboral)
  },
  pages: {
    signIn: "/login",
  },
  providers: [
    Credentials({
      name: "EasyFAB",
      credentials: {
        userId: { label: "Usuario", type: "text" },
        password: { label: "Contraseña", type: "password" },
      },
      async authorize(credentials, request) {
        const parsed = loginSchema.safeParse({
          userId: credentials?.userId,
          password: credentials?.password,
        });
        if (!parsed.success) {
          return null;
        }
        try {
          const ip = extractClientIp(request);
          const principal = await authenticateCredentials(
            parsed.data.userId,
            parsed.data.password,
            ip,
          );
          return {
            id: principal.user.id,
            name: principal.user.name,
            role: principal.user.role,
            must_change_password: principal.user.must_change_password,
            credentialRevision: principal.credentialRevision,
          };
        } catch {
          return null;
        }
      },
    }),
  ],
  callbacks: {
    jwt({ token, user }) {
      if (user) {
        token.sub = user.id;
        token.name = user.name;
        token.role = user.role;
        token.must_change_password = user.must_change_password;
        token.credentialRevision = user.credentialRevision;
      }
      return token;
    },
    session({ session, token }) {
      if (session.user && token.sub) {
        session.user.id = token.sub;
        session.user.name = (token.name as string) ?? "";
        session.user.role = token.role as UserRole;
        session.user.must_change_password = Boolean(token.must_change_password);
        session.user.credentialRevision =
          (token.credentialRevision as string) ?? "";
      }
      return session;
    },
  },
});
