import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { isSameOriginMutation, requireAdminApi } from "@/lib/admin/server";

const schema = z.object({ suspended: z.boolean(), reason: z.string().trim().min(5).max(500) });

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  if (!isSameOriginMutation(request)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const auth = await requireAdminApi(["ADMIN", "SUPERADMIN"]);
  if ("response" in auth) return auth.response;
  const { id } = await context.params;
  const raw: unknown = await request.json().catch(() => null);
  const parsed = schema.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ error: "A suspension reason is required." }, { status: 400 });
  const exists = await prisma.workspace.findUnique({ where: { id }, select: { id: true, name: true } });
  if (!exists) return NextResponse.json({ error: "Workspace not found." }, { status: 404 });
  const now = new Date();
  await prisma.$transaction(async (tx) => {
    await tx.adminWorkspaceControl.upsert({
      where: { workspaceId: id },
      create: { workspaceId: id, suspendedAt: parsed.data.suspended ? now : null, reason: parsed.data.suspended ? parsed.data.reason : null, updatedById: auth.context.userId },
      update: { suspendedAt: parsed.data.suspended ? now : null, reason: parsed.data.suspended ? parsed.data.reason : null, updatedById: auth.context.userId },
    });
    await tx.adminAuditLog.create({
      data: { adminId: auth.context.userId, action: parsed.data.suspended ? "workspace_suspended" : "workspace_unsuspended", targetType: "workspace", targetId: id, metadata: { name: exists.name, reason: parsed.data.reason }, ip: request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null, userAgent: request.headers.get("user-agent") },
    });
  });
  return NextResponse.json({ ok: true });
}

