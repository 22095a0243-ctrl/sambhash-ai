import { compare } from "bcryptjs";
import { NextResponse } from "next/server";
import { z } from "zod";
import { normalizeToE164 } from "@/lib/leads";
import { prisma } from "@/lib/prisma";

const intakeSchema = z.object({
  name: z.string().trim().min(1).max(120),
  phone: z.string().trim().min(1).max(40),
  email: z.union([z.string().trim().email().max(254), z.literal("")]).optional(),
  company: z.string().trim().max(160).optional(),
  source: z.string().trim().max(120).optional(),
  notes: z.string().trim().max(5000).optional(),
  consentStatus: z.enum(["UNKNOWN", "CONSENTED", "REVOKED"]).optional(),
  doNotCall: z.boolean().optional(),
  whatsappOptIn: z.boolean().optional(),
  defaultCountryCode: z.string().regex(/^\+[1-9]\d{0,2}$/).optional(),
}).strict();

export async function POST(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const workspace = await prisma.workspace.findUnique({
    where: { slug },
    select: { id: true, leadIntakeSecretHash: true },
  });
  const providedSecret = request.headers.get("x-outpero-lead-secret") ?? "";
  if (!workspace?.leadIntakeSecretHash || !providedSecret || providedSecret.length > 128 || !(await compare(providedSecret, workspace.leadIntakeSecretHash))) {
    return NextResponse.json({ error: "Invalid workspace or intake secret." }, { status: 401 });
  }

  const json: unknown = await request.json().catch(() => null);
  const parsed = intakeSchema.safeParse(json);
  if (!parsed.success) return NextResponse.json({ error: "Invalid lead payload." }, { status: 400 });
  const input = parsed.data;
  const phone = normalizeToE164(input.phone, input.defaultCountryCode ?? "+91");
  if (!phone) return NextResponse.json({ error: "Phone must be valid and convertible to E.164." }, { status: 400 });

  try {
    const lead = await prisma.$transaction(async (tx) => {
      const created = await tx.lead.create({
        data: {
          workspaceId: workspace.id,
          name: input.name,
          phone,
          email: input.email || null,
          company: input.company || null,
          source: input.source || "API intake",
          notes: input.notes || null,
          consentStatus: input.consentStatus ?? "UNKNOWN",
          consentedAt: input.consentStatus === "CONSENTED" ? new Date() : null,
          doNotCall: input.doNotCall ?? false,
          whatsappOptIn: input.whatsappOptIn ?? false,
          status: input.doNotCall ? "DO_NOT_CALL" : "NEW",
        },
      });
      await tx.leadActivity.create({
        data: { workspaceId: workspace.id, leadId: created.id, type: "CREATED", summary: "Lead received through the authenticated intake API." },
      });
      await tx.actionLog.create({ data: { workspaceId: workspace.id, action: "lead.created_via_api", input: { leadId: created.id }, result: { consentStatus: created.consentStatus, doNotCall: created.doNotCall, whatsappOptIn: created.whatsappOptIn } } });
      return created;
    });
    return NextResponse.json({ id: lead.id, status: lead.status }, { status: 202 });
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") {
      return NextResponse.json({ error: "A lead with this phone number already exists in this workspace." }, { status: 409 });
    }
    return NextResponse.json({ error: "Could not accept this lead." }, { status: 500 });
  }
}
