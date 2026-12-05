import { redirect } from "next/navigation";
import { getWorkspaceContext } from "@/lib/auth-workspace";
import { prisma } from "@/lib/prisma";
import LeadWorkspace from "@/components/workspace/LeadWorkspace";

export default async function LeadsPage() {
  const context = await getWorkspaceContext();
  if (!context) redirect("/auth/signin");
  const [total, leads, groupedCounts] = await Promise.all([
    prisma.lead.count({ where: { workspaceId: context.workspaceId } }),
    prisma.lead.findMany({
      where: { workspaceId: context.workspaceId },
      orderBy: { updatedAt: "desc" },
      take: 50,
      select: { id: true, name: true, phone: true, email: true, company: true, source: true, status: true, createdAt: true, updatedAt: true },
    }),
    prisma.lead.groupBy({ by: ["status"], where: { workspaceId: context.workspaceId }, _count: { _all: true } }),
  ]);
  const statusCounts = Object.fromEntries(["NEW", "CONTACTED", "INTERESTED", "CALL_BACK", "BOOKED", "WON", "LOST", "DO_NOT_CALL"].map((status) => [status, 0])) as Record<string, number>;
  for (const item of groupedCounts) statusCounts[item.status] = item._count._all;
  return <LeadWorkspace initialLeads={leads.map((lead) => ({ ...lead, createdAt: lead.createdAt.toISOString(), updatedAt: lead.updatedAt.toISOString() }))} initialTotal={total} initialStatusCounts={statusCounts} />;
}
