import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { Prisma } from "@/generated/prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { buildCreditAuditMetadata, canWritePlatformData } from "@/lib/admin/policy";
import { isSameOriginMutation, requireAdminApi } from "@/lib/admin/server";

const schema = z.object({ workspaceId: z.string().min(1), amount: z.number().positive().max(1_000_000).refine((value) => Number.isInteger(value * 10_000), "Amount can have up to four decimal places."), direction: z.enum(["add", "remove"]), reason: z.string().trim().min(5).max(500) });

export async function GET() {
  const auth = await requireAdminApi(["ADMIN", "SUPERADMIN"]);
  if ("response" in auth) return auth.response;
  const [workspaces, ledger] = await Promise.all([
    prisma.workspace.findMany({ select: { id: true, name: true, slug: true, creditBalance: true }, orderBy: { name: "asc" }, take: 500 }),
    prisma.creditLedger.findMany({ include: { workspace: { select: { id: true, name: true } } }, orderBy: { createdAt: "desc" }, take: 100 }),
  ]);
  return NextResponse.json({ workspaces, ledger });
}

export async function POST(request: Request) {
  if (!isSameOriginMutation(request)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const auth = await requireAdminApi(["ADMIN", "SUPERADMIN"]);
  if ("response" in auth) return auth.response;
  if (!canWritePlatformData(auth.context.role)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const raw: unknown = await request.json().catch(() => null);
  const parsed = schema.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ error: "Enter a workspace, valid amount, and mandatory reason." }, { status: 400 });
  const delta = new Prisma.Decimal(parsed.data.amount).mul(parsed.data.direction === "add" ? 1 : -1);
  const result = await prisma.$transaction(async (tx) => {
    const workspace = await tx.workspace.findUnique({ where: { id: parsed.data.workspaceId } });
    if (!workspace) return null;
    const nextBalance = workspace.creditBalance.add(delta);
    if (nextBalance.lessThan(0)) return false;
    await tx.workspace.update({ where: { id: workspace.id }, data: { creditBalance: nextBalance } });
    const ledger = await tx.creditLedger.create({
      data: {
        workspaceId: workspace.id,
        kind: "ADJUSTMENT",
        amount: delta,
        balanceAfter: nextBalance,
        description: parsed.data.reason,
        idempotencyKey: `admin-adjust:${auth.context.userId}:${randomUUID()}`,
        metadata: { actorId: auth.context.userId, reason: parsed.data.reason },
      },
    });
    const metadata = buildCreditAuditMetadata(Number(delta.toString()), parsed.data.reason, Number(nextBalance.toString()));
    await tx.adminAuditLog.create({
      data: { adminId: auth.context.userId, action: "credit_adjustment", targetType: "workspace", targetId: workspace.id, metadata, ip: request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null, userAgent: request.headers.get("user-agent") },
    });
    return { ledgerId: ledger.id, balance: nextBalance.toString() };
  });
  if (result === null) return NextResponse.json({ error: "Workspace not found." }, { status: 404 });
  if (result === false) return NextResponse.json({ error: "Adjustment would make the credit balance negative." }, { status: 409 });
  return NextResponse.json({ ok: true, ...result }, { status: 201 });
}
