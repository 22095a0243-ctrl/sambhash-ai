import NextAuth from "next-auth";
import { PrismaAdapter } from "@auth/prisma-adapter";
import Credentials from "next-auth/providers/credentials";
import Google from "next-auth/providers/google";
import { compare } from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/prisma";

const credentialsSchema = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(1).max(128),
});

function workspaceSlug(name: string, userId: string) {
  const base = name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 42);
  return `${base || "workspace"}-${userId.slice(-6).toLowerCase()}`;
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  adapter: PrismaAdapter(prisma),
  session: { strategy: "jwt" },
  pages: { signIn: "/auth/signin" },
  providers: [
    Google,
    Credentials({
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(rawCredentials) {
        const parsed = credentialsSchema.safeParse(rawCredentials);
        if (!parsed.success) return null;
        const user = await prisma.user.findUnique({
          where: { email: parsed.data.email.toLowerCase() },
          include: { adminControl: { select: { isDisabled: true, forcePasswordResetAt: true } } },
        });
        if (!user?.passwordHash || user.platformRole !== "USER" || user.adminControl?.isDisabled || user.adminControl?.forcePasswordResetAt) return null;
        if (!(await compare(parsed.data.password, user.passwordHash))) return null;
        return {
          id: user.id,
          email: user.email,
          name: user.name,
          image: user.image,
        };
      },
    }),
  ],
  callbacks: {
    async signIn({ user }) {
      if (!user.id) return false;
      const current = await prisma.user.findUnique({ where: { id: user.id }, select: { platformRole: true, adminControl: { select: { isDisabled: true, forcePasswordResetAt: true } } } });
      return current?.platformRole === "USER" && !current.adminControl?.isDisabled && !current.adminControl?.forcePasswordResetAt;
    },
    async jwt({ token, user }) {
      if (user?.id) token.sub = user.id;
      if (token.sub) {
        const record = await prisma.user.findUnique({
          where: { id: token.sub },
          select: { workspaceId: true, platformRole: true, adminControl: { select: { isDisabled: true, forcePasswordResetAt: true } } },
        });
        if (record?.platformRole !== "USER" || record.adminControl?.isDisabled || record.adminControl?.forcePasswordResetAt) return {};
        token.workspaceId = record?.workspaceId ?? null;
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user && token.sub) {
        session.user.id = token.sub;
        session.user.workspaceId = token.workspaceId ?? null;
      }
      return session;
    },
  },
  events: {
    async createUser({ user }) {
      if (!user.email || !user.id) return;
      const userId = user.id;
      const current = await prisma.user.findUnique({
        where: { id: userId },
        select: { workspaceId: true },
      });
      if (current?.workspaceId) return;
      const label = (user.name?.trim() || user.email.split("@")[0] || "My") + "’s workspace";
      await prisma.$transaction(async (tx) => {
        const workspace = await tx.workspace.create({
          data: { name: label, slug: workspaceSlug(label, userId), ownerId: userId },
        });
        await tx.user.update({
          where: { id: userId },
          data: { workspaceId: workspace.id, role: "OWNER" },
        });
      });
    },
  },
});
