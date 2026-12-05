import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { canRemoveSuperadmin } from "@/lib/admin/policy";
import { isSameOriginMutation, requireAdminApi } from "@/lib/admin/server";

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  if (!isSameOriginMutation(request)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const auth = await requireAdminApi(["SUPERADMIN"]);
  if ("response" in auth) return auth.response;
  const { id } = await context.params;
  const target = await prisma.user.findUnique({ where: { id }, select: { id: true, platformRole: true } });
  if (!target || !["SUPPORT", "ADMIN", "SUPERADMIN"].includes(target.platformRole)) return NextResponse.json({ error: "Staff account not found." }, { status: 404 });
  const superadminCount = await prisma.user.count({ where: { platformRole: "SUPERADMIN" } });
  if (!canRemoveSuperadmin(target.platformRole, target.id, auth.context.userId, superadminCount)) return NextResponse.json({ error: "You cannot remove yourself or the last SUPERADMIN." }, { status: 409 });
  const now = new Date();
  await prisma.$transaction(async (tx) => {
    await tx.adminSession.updateMany({ where: { userId: id, revokedAt: null }, data: { revokedAt: now } });
    await tx.adminUserControl.upsert({ where: { userId: id }, create: { userId: id, isDisabled: true, updatedById: auth.context.userId }, update: { isDisabled: true, updatedById: auth.context.userId } });
    await tx.user.update({ where: { id }, data: { platformRole: "USER" } });
    await tx.adminAuditLog.create({ data: { adminId: auth.context.userId, action: "admin_removed", targetType: "admin_user", targetId: id, metadata: { previousRole: target.platformRole }, ip: request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null, userAgent: request.headers.get("user-agent") } });
  });
  return NextResponse.json({ ok: true });
}

