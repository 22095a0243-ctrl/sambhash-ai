import bcrypt from "bcryptjs";
import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { hashAdminToken } from "@/lib/admin/tokens";
import { isSameOriginMutation } from "@/lib/admin/server";
import { isInviteUsable } from "@/lib/admin/policy";

const schema = z.object({
  token: z.string().min(32).max(128),
  name: z.string().trim().min(2).max(80),
  password: z.string().min(12).max(128),
});

export async function POST(request: Request) {
  if (!isSameOriginMutation(request)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const raw: unknown = await request.json().catch(() => null);
  const parsed = schema.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ error: "Invitation is invalid or expired." }, { status: 400 });
  const now = new Date();
  const invite = await prisma.adminInvite.findUnique({ where: { tokenHash: hashAdminToken(parsed.data.token) } });
  if (!invite || !isInviteUsable(invite.usedAt, invite.expiresAt, now) || !["SUPPORT", "ADMIN"].includes(invite.role)) {
    return NextResponse.json({ error: "Invitation is invalid or expired." }, { status: 400 });
  }
  const existing = await prisma.user.findUnique({ where: { email: invite.email }, select: { id: true } });
  if (existing) return NextResponse.json({ error: "Invitation is invalid or expired." }, { status: 400 });

  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null;
  const userAgent = request.headers.get("user-agent");
  const passwordHash = await bcrypt.hash(parsed.data.password, 12);
  try {
    await prisma.$transaction(async (tx) => {
      const claimed = await tx.adminInvite.updateMany({
        where: { id: invite.id, usedAt: null, expiresAt: { gt: now } },
        data: { usedAt: now },
      });
      if (claimed.count !== 1) throw new Error("Invitation is no longer valid.");
      const user = await tx.user.create({
        data: { email: invite.email, name: parsed.data.name, passwordHash, platformRole: invite.role },
        select: { id: true },
      });
      await tx.adminAuditLog.create({
        data: { adminId: invite.invitedById, action: "admin_invite_accepted", targetType: "admin_user", targetId: user.id, metadata: { role: invite.role }, ip, userAgent },
      });
    });
  } catch {
    return NextResponse.json({ error: "Invitation is invalid or expired." }, { status: 400 });
  }
  return NextResponse.json({ ok: true });
}
