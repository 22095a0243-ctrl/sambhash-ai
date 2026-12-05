import { NextResponse } from "next/server";
import { z } from "zod";
import { getWorkspaceContext } from "@/lib/auth-workspace";
import { LEAD_STATUSES, normalizeToE164 } from "@/lib/leads";
import { prisma } from "@/lib/prisma";

const updateSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  phone: z.string().trim().min(1).max(40).optional(),
  email: z.union([z.string().trim().email().max(254), z.literal(""), z.null()]).optional(),
  company: z.union([z.string().trim().max(160), z.literal(""), z.null()]).optional(),
  source: z.union([z.string().trim().max(120), z.literal(""), z.null()]).optional(),
  status: z.enum(LEAD_STATUSES).optional(),
  consentStatus: z.enum(["UNKNOWN", "CONSENTED", "REVOKED"]).optional(),
  whatsappOptIn: z.boolean().optional(),
  doNotCall: z.boolean().optional(),
  notes: z.union([z.string().trim().max(5000), z.literal(""), z.null()]).optional(),
  defaultCountryCode: z.string().regex(/^\+[1-9]\d{0,2}$/).optional(),
}).strict();

type RouteProps = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: RouteProps) {
  const context = await getWorkspaceContext();
  if (!context) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  const json: unknown = await request.json().catch(() => null);
  const parsed = updateSchema.safeParse(json);
  if (!parsed.success || Object.keys(parsed.data ?? {}).length === 0) {
    return NextResponse.json({ error: "No valid lead changes were provided." }, { status: 400 });
  }
  const input = parsed.data;
  const before = await prisma.lead.findFirst({ where: { id, workspaceId: context.workspaceId } });
  if (!before) return NextResponse.json({ error: "Lead not found." }, { status: 404 });

  const phone = input.phone ? normalizeToE164(input.phone, input.defaultCountryCode ?? "+91") : undefined;
  if (input.phone && !phone) return NextResponse.json({ error: "Enter a valid E.164 phone number." }, { status: 400 });
  const { defaultCountryCode: _countryCode, ...changes } = input;
  void _countryCode;
  const status = changes.status ?? (changes.doNotCall === undefined ? undefined : changes.doNotCall ? "DO_NOT_CALL" : before.status === "DO_NOT_CALL" ? "NEW" : before.status);
  const doNotCall = status ? status === "DO_NOT_CALL" : changes.doNotCall;
  const data = {
    ...changes,
    ...(status !== undefined ? { status } : {}),
    ...(phone ? { phone } : {}),
    ...(changes.email !== undefined ? { email: changes.email || null } : {}),
    ...(changes.company !== undefined ? { company: changes.company || null } : {}),
    ...(changes.source !== undefined ? { source: changes.source || null } : {}),
    ...(changes.notes !== undefined ? { notes: changes.notes || null } : {}),
    ...(changes.consentStatus !== undefined ? { consentStatus: changes.consentStatus, consentedAt: changes.consentStatus === "CONSENTED" ? new Date() : null } : {}),
    ...(doNotCall !== undefined ? { doNotCall } : {}),
  };

  try {
    const lead = await prisma.$transaction(async (tx) => {
      const updated = await tx.lead.update({ where: { id }, data });
      if (status && status !== before.status) {
        await tx.leadActivity.create({ data: { workspaceId: context.workspaceId, leadId: id, type: "STATUS_CHANGED", summary: `Status changed from ${before.status.toLowerCase().replaceAll("_", " ")} to ${status.toLowerCase().replaceAll("_", " ")}.`, metadata: { from: before.status, to: status } } });
      } else {
        await tx.leadActivity.create({ data: { workspaceId: context.workspaceId, leadId: id, type: "PROFILE_UPDATED", summary: "Lead profile updated." } });
      }
      if (changes.consentStatus !== undefined && changes.consentStatus !== before.consentStatus) {
        await tx.actionLog.create({ data: { workspaceId: context.workspaceId, action: "lead.call_consent_updated", input: { leadId: id, from: before.consentStatus }, result: { to: changes.consentStatus, actorUserId: context.userId } } });
      }
      if (doNotCall !== undefined && doNotCall !== before.doNotCall) {
        await tx.actionLog.create({ data: { workspaceId: context.workspaceId, action: "lead.dnd_updated", input: { leadId: id, from: before.doNotCall }, result: { to: doNotCall, actorUserId: context.userId } } });
      }
      if (changes.whatsappOptIn !== undefined && changes.whatsappOptIn !== before.whatsappOptIn) {
        await tx.actionLog.create({ data: { workspaceId: context.workspaceId, action: "lead.whatsapp_consent_updated", input: { leadId: id, from: before.whatsappOptIn }, result: { to: changes.whatsappOptIn, actorUserId: context.userId } } });
      }
      return updated;
    });
    return NextResponse.json({ lead });
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") {
      return NextResponse.json({ error: "A lead with this phone number already exists in this workspace." }, { status: 409 });
    }
    return NextResponse.json({ error: "Could not update the lead." }, { status: 500 });
  }
}
