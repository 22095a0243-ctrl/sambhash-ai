import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { adminAppUrl, isSameOriginMutation, requireAdminApi, sendAdminEmail } from "@/lib/admin/server";
import { canRemoveSuperadmin } from "@/lib/admin/policy";
import { createOpaqueToken, hashAdminToken } from "@/lib/admin/tokens";

const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("disable") }),
  z.object({ action: z.literal("enable") }),
  z.object({ action: z.literal("force_password_reset") }),
  z.object({ action: z.literal("role"), role: z.enum(["USER", "SUPPORT", "ADMIN", "SUPERADMIN"]) }),
]);

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  if (!isSameOriginMutation(request)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const auth = await requireAdminApi(["ADMIN", "SUPERADMIN"]);
  if ("response" in auth) return auth.response;
  const { id } = await context.params;
  const raw: unknown = await request.json().catch(() => null);
  const parsed = schema.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ error: "Invalid user action." }, { status: 400 });
  const target = await prisma.user.findUnique({ where: { id }, select: { id: true, name: true, email: true, platformRole: true } });
  if (!target) return NextResponse.json({ error: "User not found." }, { status: 404 });
  const action = parsed.data.action;
  if (action === "role" && auth.context.role !== "SUPERADMIN") return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (target.platformRole !== "USER" && auth.context.role !== "SUPERADMIN") return NextResponse.json({ error: "Not found" }, { status: 404 });
  if ((action === "disable" || action === "role") && id === auth.context.userId) return NextResponse.json({ error: "You cannot disable or change your own account." }, { status: 409 });

  const nextRole = action === "role" ? parsed.data.role : target.platformRole;
  if (action === "role" && target.platformRole === "USER" && nextRole !== "USER") {
    return NextResponse.json({ error: "Customer accounts cannot be promoted. Invite staff through Admin Team instead." }, { status: 409 });
  }
  if (action === "role" && target.platformRole === "SUPERADMIN" && nextRole !== "SUPERADMIN") {
    const count = await prisma.user.count({ where: { platformRole: "SUPERADMIN" } });
    if (!canRemoveSuperadmin(target.platformRole, id, auth.context.userId, count)) return NextResponse.json({ error: "Cannot demote the last SUPERADMIN or your own account." }, { status: 409 });
  }
  if (action === "disable" && target.platformRole === "SUPERADMIN") {
    const count = await prisma.user.count({ where: { platformRole: "SUPERADMIN" } });
    if (!canRemoveSuperadmin(target.platformRole, id, auth.context.userId, count)) return NextResponse.json({ error: "Cannot disable the last SUPERADMIN or your own account." }, { status: 409 });
  }

  if (action === "force_password_reset") {
    if (!target.email) return NextResponse.json({ error: "This account has no email address for password recovery." }, { status: 400 });
    const token = createOpaqueToken();
    const reset = await prisma.adminPasswordReset.create({ data: { userId: id, tokenHash: hashAdminToken(token), expiresAt: new Date(Date.now() + 60 * 60 * 1000) } });
    try {
      const isStaff = ["SUPPORT", "ADMIN", "SUPERADMIN"].includes(target.platformRole);
      const link = isStaff ? adminAppUrl(`/admin/reset/${encodeURIComponent(token)}`) : adminAppUrl(`/reset-password?token=${encodeURIComponent(token)}`);
      await sendAdminEmail(target.email, "Reset your SambhashAI password", `<p>A platform administrator requested a password reset for your account.</p><p><a href="${link}">Reset your password</a></p><p>This link expires in 60 minutes.</p>`);
    } catch {
      await prisma.adminPasswordReset.delete({ where: { id: reset.id } });
      return NextResponse.json({ error: "The reset email could not be sent." }, { status: 503 });
    }
    await prisma.$transaction(async (tx) => {
      await tx.adminUserControl.upsert({ where: { userId: id }, create: { userId: id, forcePasswordResetAt: new Date(), updatedById: auth.context.userId }, update: { forcePasswordResetAt: new Date(), updatedById: auth.context.userId } });
      await tx.adminSession.updateMany({ where: { userId: id, revokedAt: null }, data: { revokedAt: new Date() } });
      await tx.adminAuditLog.create({ data: { adminId: auth.context.userId, action: "password_reset_forced", targetType: "admin_user", targetId: id, ip: request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null, userAgent: request.headers.get("user-agent") } });
    });
    return NextResponse.json({ ok: true });
  }

  const now = new Date();
  await prisma.$transaction(async (tx) => {
    if (action === "disable" || action === "enable") {
      await tx.adminUserControl.upsert({ where: { userId: id }, create: { userId: id, isDisabled: action === "disable", updatedById: auth.context.userId }, update: { isDisabled: action === "disable", updatedById: auth.context.userId } });
      if (action === "disable") await tx.adminSession.updateMany({ where: { userId: id, revokedAt: null }, data: { revokedAt: now } });
    }
    if (action === "role") {
      await tx.user.update({ where: { id }, data: { platformRole: nextRole } });
      if (nextRole === "USER") await tx.adminSession.updateMany({ where: { userId: id, revokedAt: null }, data: { revokedAt: now } });
    }
    await tx.adminAuditLog.create({
      data: {
        adminId: auth.context.userId,
        action: action === "role" ? "role_changed" : action === "disable" ? "user_disabled" : "user_enabled",
        targetType: "user",
        targetId: id,
        metadata: action === "role" ? { previousRole: target.platformRole, role: nextRole } : {},
        ip: request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null,
        userAgent: request.headers.get("user-agent"),
      },
    });
  });
  return NextResponse.json({ ok: true });
}

