import { NextResponse } from "next/server";
import { z } from "zod";
import { getWorkspaceContext } from "@/lib/auth-workspace";
import { LEAD_STATUSES } from "@/lib/leads";
import { prisma } from "@/lib/prisma";

const bulkSchema = z.object({
  ids: z.array(z.string().min(1).max(64)).min(1).max(500),
  action: z.discriminatedUnion("type", [
    z.object({ type: z.literal("status"), status: z.enum(LEAD_STATUSES) }),
    z.object({ type: z.literal("dnc"), value: z.boolean() }),
    z.object({ type: z.literal("delete") }),
  ]),
});

export async function POST(request: Request) {
  const context = await getWorkspaceContext();
  if (!context) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const json: unknown = await request.json().catch(() => null);
  const parsed = bulkSchema.safeParse(json);
  if (!parsed.success) return NextResponse.json({ error: "Invalid bulk action." }, { status: 400 });

  const ids = Array.from(new Set(parsed.data.ids));
  const leads = await prisma.lead.findMany({
    where: { workspaceId: context.workspaceId, id: { in: ids } },
    select: { id: true, status: true },
  });
  const ownedIds = leads.map((lead) => lead.id);
  if (!ownedIds.length) return NextResponse.json({ updated: 0 });

  const action = parsed.data.action;
  if (action.type === "delete") {
    const result = await prisma.lead.deleteMany({ where: { workspaceId: context.workspaceId, id: { in: ownedIds } } });
    return NextResponse.json({ updated: result.count });
  }

  const status = action.type === "status" ? action.status : action.value ? "DO_NOT_CALL" : "NEW";
  const doNotCall = status === "DO_NOT_CALL";
  await prisma.$transaction([
    prisma.lead.updateMany({ where: { workspaceId: context.workspaceId, id: { in: ownedIds } }, data: { status, doNotCall } }),
    prisma.leadActivity.createMany({
      data: leads.filter((lead) => lead.status !== status).map((lead) => ({
        workspaceId: context.workspaceId,
        leadId: lead.id,
        type: "STATUS_CHANGED" as const,
        summary: `Status changed to ${status.toLowerCase().replaceAll("_", " ")} in a bulk update.`,
        metadata: { from: lead.status, to: status },
      })),
    }),
  ]);
  await prisma.actionLog.createMany({ data: leads.filter((lead) => lead.status !== status).map((lead) => ({
    workspaceId: context.workspaceId,
    action: action.type === "dnc" || status === "DO_NOT_CALL" ? "lead.dnd_bulk_updated" : "lead.status_bulk_updated",
    input: { leadId: lead.id, from: lead.status },
    result: { to: status, actorUserId: context.userId },
  })) });
  return NextResponse.json({ updated: ownedIds.length });
}
