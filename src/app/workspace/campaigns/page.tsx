import { redirect } from "next/navigation";
import CampaignWorkspace from "@/components/workspace/CampaignWorkspace";
import { getWorkspaceContext } from "@/lib/auth-workspace";
import { prisma } from "@/lib/prisma";

export default async function CampaignsPage() {
  const context = await getWorkspaceContext();
  if (!context) redirect("/auth/signin");
  const [leadLists, agents, leads, campaigns] = await Promise.all([
    prisma.leadList.findMany({ where: { workspaceId: context.workspaceId }, orderBy: { updatedAt: "desc" }, include: { leads: { include: { lead: { select: { consentStatus: true, doNotCall: true, status: true } } } } } }),
    prisma.agent.findMany({ where: { workspaceId: context.workspaceId, status: "ACTIVE" }, orderBy: { name: "asc" }, select: { id: true, name: true, status: true, language: true } }),
    prisma.lead.findMany({ where: { workspaceId: context.workspaceId }, orderBy: { createdAt: "desc" }, take: 500, select: { id: true, name: true, phone: true, consentStatus: true, doNotCall: true, status: true } }),
    prisma.campaign.findMany({ where: { workspaceId: context.workspaceId }, orderBy: { updatedAt: "desc" }, select: { id: true, name: true, status: true, callingStart: true, callingEnd: true, callingTimezone: true, callingDays: true, concurrency: true, autoRetry: true, maxAttempts: true, createdAt: true, updatedAt: true, agent: { select: { id: true, name: true, status: true } }, leadList: { select: { id: true, name: true } } } }),
  ]);
  return <CampaignWorkspace
    initialLists={leadLists.map((list) => ({ id: list.id, name: list.name, total: list.leads.length, eligible: list.leads.filter(({ lead }) => lead.consentStatus === "CONSENTED" && !lead.doNotCall && lead.status !== "DO_NOT_CALL").length }))}
    initialAgents={agents}
    initialLeads={leads}
    initialCampaigns={campaigns.map((campaign) => ({ ...campaign, createdAt: campaign.createdAt.toISOString(), updatedAt: campaign.updatedAt.toISOString(), progress: { targets: 0, attempts: 0, completed: 0, interested: 0, callBack: 0, notInterested: 0, noAnswer: 0 } }))}
    totalLeads={await prisma.lead.count({ where: { workspaceId: context.workspaceId } })}
  />;
}
