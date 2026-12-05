import { NextResponse } from "next/server";
import { hash } from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/prisma";

const registerSchema = z.object({
  name: z.string().trim().min(1).max(80),
  workspaceName: z.string().trim().min(2).max(80),
  email: z.string().trim().email().max(254),
  password: z.string().min(10).max(128),
});

function makeSlug(name: string, suffix: string) {
  const base = name.toLowerCase().normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "").slice(0, 42);
  return `${base || "workspace"}-${suffix.slice(-6).toLowerCase()}`;
}

function getDatabaseErrorCode(error: unknown): string | null {
  if (!error || typeof error !== "object") return null;
  if ("code" in error && typeof error.code === "string") return error.code;
  if ("errorCode" in error && typeof error.errorCode === "string") return error.errorCode;
  if ("cause" in error) return getDatabaseErrorCode(error.cause);
  return null;
}

function isDatabaseUnavailable(error: unknown) {
  const code = getDatabaseErrorCode(error);
  if (["P1000", "P1001", "P1002", "P1017", "P2021", "P2022", "P2024", "ECONNREFUSED", "ENOTFOUND", "ETIMEDOUT"].includes(code ?? "")) return true;
  if (error instanceof Error) {
    if (error.name === "PrismaClientInitializationError") return true;
    return /ECONNREFUSED|ENOTFOUND|ETIMEDOUT|can't reach database|cannot connect/i.test(error.message);
  }
  return false;
}

export async function POST(request: Request) {
  const json: unknown = await request.json().catch(() => null);
  const parsed = registerSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "Enter a name, workspace, valid email, and password of at least 10 characters." }, { status: 400 });
  }

  const email = parsed.data.email.toLowerCase();
  try {
    const existing = await prisma.user.findUnique({ where: { email }, select: { id: true } });
    if (existing) return NextResponse.json({ error: "An account already exists for this email." }, { status: 409 });

    const passwordHash = await hash(parsed.data.password, 12);
    const user = await prisma.$transaction(async (tx) => {
      const createdUser = await tx.user.create({
        data: { name: parsed.data.name, email, passwordHash, role: "OWNER" },
      });
      const workspace = await tx.workspace.create({
        data: {
          name: parsed.data.workspaceName,
          slug: makeSlug(parsed.data.workspaceName, createdUser.id),
          ownerId: createdUser.id,
        },
      });
      return tx.user.update({
        where: { id: createdUser.id },
        data: { workspaceId: workspace.id },
        select: { id: true },
      });
    });
    return NextResponse.json({ userId: user.id }, { status: 201 });
  } catch (error) {
    const prismaCode = getDatabaseErrorCode(error);
    if (prismaCode === "P2002") return NextResponse.json({ error: "An account already exists for this email." }, { status: 409 });
    if (isDatabaseUnavailable(error)) {
      const databaseUrl = process.env.DATABASE_URL ?? "";
      let pointsToLocalhost = false;
      try { pointsToLocalhost = ["localhost", "127.0.0.1", "::1"].includes(new URL(databaseUrl).hostname); } catch { pointsToLocalhost = !databaseUrl; }
      const message = pointsToLocalhost && process.env.NEXT_PUBLIC_SUPABASE_URL
        ? "Your Supabase project is configured, but DATABASE_URL still points to localhost. Set DATABASE_URL to the PostgreSQL connection string from Supabase Dashboard → Connect, then apply Prisma migrations."
        : "Could not connect to PostgreSQL. Check DATABASE_URL and apply Prisma migrations before creating an account.";
      return NextResponse.json({ error: message }, { status: 503 });
    }
    return NextResponse.json({ error: "Could not create the account. Please try again." }, { status: 500 });
  }
}
