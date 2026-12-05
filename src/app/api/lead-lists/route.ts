import { NextResponse } from "next/server";
import { z } from "zod";
import { getWorkspaceContext } from "@/lib/auth-workspace";
import { prisma } from "@/lib/prisma";

const createListSchema = z.object({
  name: z.string().trim().min(2).max(80),
  description: z.string().trim().max(500).optional(),
  leadIds: z.array(z.string().min(1).max(64)).min(1).max(5000),
}).strict();

export async function GET() {
  const context = await getWorkspaceContext();
  if (!context) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const lists = await prisma.leadList.findMany({
    where: { workspaceId: context.workspaceId },
    orderBy: { updatedAt: "desc" },
    include: { leads: { include: { lead: { select: { consentStatus: true, doNotCall: true, status: true } } } } },
  });
  return NextResponse.json({ lists: lists.map((list) => ({
    id: list.id,
    name: list.name,
    description: list.description,
    total: list.leads.length,
    eligible: list.leads.filter(({ lead }) => lead.consentStatus === "CONSENTED" && !lead.doNotCall && lead.status !== "DO_NOT_CALL").length,
  })) });
}

export async function POST(request: Request) {
  const context = await getWorkspaceContext();
  if (!context) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const json: unknown = await request.json().catch(() => null);
  const parsed = createListSchema.safeParse(json);
  if (!parsed.success) return NextResponse.json({ error: "Provide a list name and at least one lead." }, { status: 400 });
  const ids = Array.from(new Set(parsed.data.leadIds));
  const ownedLeads = await prisma.lead.findMany({ where: { workspaceId: context.workspaceId, id: { in: ids } }, select: { id: true } });
  if (ownedLeads.length !== ids.length) return NextResponse.json({ error: "One or more selected leads are unavailable in this workspace." }, { status: 400 });
  try {
    const list = await prisma.$transaction(async (tx) => {
      const created = await tx.leadList.create({ data: { workspaceId: context.workspaceId, name: parsed.data.name, description: parsed.data.description || null } });
      await tx.leadListItem.createMany({ data: ids.map((leadId) => ({ leadListId: created.id, leadId })) });
      return created;
    });
    return NextResponse.json({ list: { id: list.id, name: list.name, total: ids.length } }, { status: 201 });
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") {
      return NextResponse.json({ error: "A list with that name already exists." }, { status: 409 });
    }
    return NextResponse.json({ error: "Could not create this lead list." }, { status: 500 });
  }
}
