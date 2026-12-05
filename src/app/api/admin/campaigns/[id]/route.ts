import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { isSameOriginMutation, requireAdminApi } from "@/lib/admin/server";

const schema = z.object({ action: z.enum(["pause", "resume", "cancel"]) });

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  if (!isSameOriginMutation(request)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const auth = await requireAdminApi(["ADMIN", "SUPERADMIN"]);
  if ("response" in auth) return auth.response;
  const { id } = await context.params;
  const raw: unknown = await request.json().catch(() => null);
  const parsed = schema.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ error: "Invalid campaign action." }, { status: 400 });
  const current = await prisma.campaign.findUnique({ where: { id }, select: { id: true, status: true } });
  if (!current) return NextResponse.json({ error: "Campaign not found." }, { status: 404 });
  if (parsed.data.action === "pause" && !["RUNNING", "SCHEDULED"].includes(current.status)) return NextResponse.json({ error: "Only active or scheduled campaigns can be paused." }, { status: 409 });
  if (parsed.data.action === "resume" && current.status !== "PAUSED") return NextResponse.json({ error: "Only paused campaigns can be resumed." }, { status: 409 });
  if (parsed.data.action === "cancel" && ["COMPLETED", "CANCELLED"].includes(current.status)) return NextResponse.json({ error: "Campaign is already finished." }, { status: 409 });
  const nextStatus = parsed.data.action === "pause" ? "PAUSED" : parsed.data.action === "resume" ? "RUNNING" : "CANCELLED";
  await prisma.$transaction(async (tx) => {
    await tx.campaign.update({ where: { id }, data: { status: nextStatus, ...(nextStatus === "CANCELLED" ? { completedAt: new Date() } : {}) } });
    await tx.adminAuditLog.create({ data: { adminId: auth.context.userId, action: `campaign_${parsed.data.action}`, targetType: "campaign", targetId: id, metadata: { oldStatus: current.status, newStatus: nextStatus }, ip: request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null, userAgent: request.headers.get("user-agent") } });
  });
  return NextResponse.json({ ok: true, status: nextStatus });
}
