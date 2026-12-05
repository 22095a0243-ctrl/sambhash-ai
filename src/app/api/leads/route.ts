import { NextResponse } from "next/server";
import { z } from "zod";
import { getWorkspaceContext } from "@/lib/auth-workspace";
import { LEAD_STATUSES, normalizeToE164 } from "@/lib/leads";
import { prisma } from "@/lib/prisma";

const createLeadSchema = z.object({
  name: z.string().trim().min(1).max(120),
  phone: z.string().trim().min(1).max(40),
  email: z.union([z.string().trim().email().max(254), z.literal("")]).optional(),
  company: z.string().trim().max(160).optional(),
  source: z.string().trim().max(120).optional(),
  status: z.enum(LEAD_STATUSES).optional(),
  consentStatus: z.enum(["UNKNOWN", "CONSENTED", "REVOKED"]).optional(),
  notes: z.string().trim().max(5000).optional(),
  defaultCountryCode: z.string().regex(/^\+[1-9]\d{0,2}$/).optional(),
});

export async function GET(request: Request) {
  const context = await getWorkspaceContext();
  if (!context) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const url = new URL(request.url);
  const query = (url.searchParams.get("search") ?? "").trim().slice(0, 150);
  const requestedStatus = url.searchParams.get("status") ?? "ALL";
  const status = LEAD_STATUSES.find((item) => item === requestedStatus);
  if (requestedStatus !== "ALL" && !status) {
    return NextResponse.json({ error: "Invalid lead status." }, { status: 400 });
  }
  const page = Math.max(1, Number.parseInt(url.searchParams.get("page") ?? "1", 10) || 1);
  const where = {
    workspaceId: context.workspaceId,
    ...(status ? { status } : {}),
    ...(query ? {
      OR: [
        { name: { contains: query, mode: "insensitive" as const } },
        { phone: { contains: query } },
        { email: { contains: query, mode: "insensitive" as const } },
        { company: { contains: query, mode: "insensitive" as const } },
      ],
    } : {}),
  };
  const [total, leads, groupedCounts] = await Promise.all([
    prisma.lead.count({ where }),
    prisma.lead.findMany({
      where,
      orderBy: { updatedAt: "desc" },
      skip: (page - 1) * 50,
      take: 50,
      select: { id: true, name: true, phone: true, email: true, company: true, source: true, status: true, createdAt: true, updatedAt: true },
    }),
    prisma.lead.groupBy({ by: ["status"], where: { workspaceId: context.workspaceId }, _count: { _all: true } }),
  ]);
  const counts = Object.fromEntries(LEAD_STATUSES.map((item) => [item, 0])) as Record<(typeof LEAD_STATUSES)[number], number>;
  for (const item of groupedCounts) counts[item.status] = item._count._all;
  return NextResponse.json({ leads, total, page, pageSize: 50, counts });
}

export async function POST(request: Request) {
  const context = await getWorkspaceContext();
  if (!context) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const json: unknown = await request.json().catch(() => null);
  const parsed = createLeadSchema.safeParse(json);
  if (!parsed.success) return NextResponse.json({ error: "Check the lead details and try again." }, { status: 400 });
  const input = parsed.data;
  const phone = normalizeToE164(input.phone, input.defaultCountryCode ?? "+91");
  if (!phone) return NextResponse.json({ error: "Enter a valid phone number that can be formatted as E.164." }, { status: 400 });

  const status = input.status ?? "NEW";
  try {
    const lead = await prisma.$transaction(async (tx) => {
      const created = await tx.lead.create({
        data: {
          workspaceId: context.workspaceId,
          name: input.name,
          phone,
          email: input.email || null,
          company: input.company || null,
          source: input.source || "Manual",
          status,
          consentStatus: input.consentStatus ?? "UNKNOWN",
          consentedAt: input.consentStatus === "CONSENTED" ? new Date() : null,
          doNotCall: status === "DO_NOT_CALL",
          notes: input.notes || null,
        },
      });
      await tx.leadActivity.create({
        data: { workspaceId: context.workspaceId, leadId: created.id, type: "CREATED", summary: "Lead added to the workspace." },
      });
      return created;
    });
    return NextResponse.json({ lead }, { status: 201 });
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") {
      return NextResponse.json({ error: "A lead with this phone number already exists in this workspace." }, { status: 409 });
    }
    return NextResponse.json({ error: "Could not save the lead." }, { status: 500 });
  }
}
