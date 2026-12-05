import bcrypt from "bcryptjs";
import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { hashAdminToken } from "@/lib/admin/tokens";
import { isSameOriginMutation } from "@/lib/admin/server";

const schema = z.object({ token: z.string().min(32).max(128), password: z.string().min(12).max(128) });

export async function POST(request: Request) {
  if (!isSameOriginMutation(request)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const raw: unknown = await request.json().catch(() => null);
  const parsed = schema.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ error: "Reset link is invalid or expired." }, { status: 400 });
  const now = new Date();
  const reset = await prisma.adminPasswordReset.findUnique({ where: { tokenHash: hashAdminToken(parsed.data.token) }, include: { user: true } });
  if (!reset || reset.usedAt || reset.expiresAt <= now) {
    return NextResponse.json({ error: "Reset link is invalid or expired." }, { status: 400 });
  }
  const passwordHash = await bcrypt.hash(parsed.data.password, 12);
  await prisma.$transaction(async (tx) => {
    const claimed = await tx.adminPasswordReset.updateMany({ where: { id: reset.id, usedAt: null, expiresAt: { gt: now } }, data: { usedAt: now } });
    if (claimed.count !== 1) throw new Error("Reset already used.");
    await tx.user.update({ where: { id: reset.userId }, data: { passwordHash } });
    if (reset.user.platformRole !== "USER") {
      await tx.adminSession.updateMany({ where: { userId: reset.userId, revokedAt: null }, data: { revokedAt: now } });
    }
    await tx.adminUserControl.updateMany({ where: { userId: reset.userId }, data: { forcePasswordResetAt: null } });
    await tx.adminAuditLog.create({
      data: {
        adminId: reset.userId,
        action: "password_reset_completed",
        targetType: reset.user.platformRole === "USER" ? "user" : "admin_user",
        targetId: reset.userId,
        ip: request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null,
        userAgent: request.headers.get("user-agent"),
      },
    });
  });
  return NextResponse.json({ ok: true });
}
