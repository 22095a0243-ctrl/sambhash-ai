import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { isSameOriginMutation, requireAdminApi } from "@/lib/admin/server";

const schema = z.object({ status: z.enum(["NEW", "CONTACTED", "INTERESTED", "CALL_BACK", "BOOKED", "WON", "LOST", "DO_NOT_CALL"]).optional(), doNotCall: z.boolean().optional() }).refine((value) => value.status !== undefined || value.doNotCall !== undefined);

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  if (!isSameOriginMutation(request)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const auth = await requireAdminApi(["ADMIN", "SUPERADMIN"]);
  if ("response" in auth) return auth.response;
  const { id } = await context.params;
  const raw: unknown = await request.json().catch(() => null);
  const parsed = schema.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ error: "Choose a lead status or DND value." }, { status: 400 });
  const lead = await prisma.lead.findUnique({ where: { id }, select: { id: true, workspaceId: true, status: true, doNotCall: true } });
  if (!lead) return NextResponse.json({ error: "Lead not found." }, { status: 404 });
  await prisma.$transaction(async (tx) => {
    await tx.lead.update({ where: { id }, data: parsed.data });
    await tx.leadActivity.create({ data: { workspaceId: lead.workspaceId, leadId: id, type: "STATUS_CHANGED", summary: `Admin ${auth.context.email} updated lead status or DND setting.`, metadata: parsed.data } });
    await tx.adminAuditLog.create({ data: { adminId: auth.context.userId, action: "lead_updated", targetType: "lead", targetId: id, metadata: parsed.data, ip: request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null, userAgent: request.headers.get("user-agent") } });
  });
  return NextResponse.json({ ok: true });
}

