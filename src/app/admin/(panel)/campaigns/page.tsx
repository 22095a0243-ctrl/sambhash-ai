import { prisma } from "@/lib/prisma";
import { requireAdminPage } from "@/lib/admin/server";
import AdminCampaignTable from "@/components/admin/AdminCampaignTable";

export default async function AdminCampaignsPage() {
  await requireAdminPage(["ADMIN", "SUPERADMIN"]);
  const campaigns = await prisma.campaign.findMany({ include: { workspace: { select: { name: true } }, agent: { select: { name: true } }, _count: { select: { leads: true } } }, orderBy: { createdAt: "desc" }, take: 200 });
  return <><p className="text-xs font-bold uppercase tracking-[0.2em] text-indigo-300">Calling operations</p><h1 className="mt-2 text-3xl font-bold">Campaigns</h1><p className="mt-2 text-sm text-slate-400">Pause, resume, or cancel campaign execution. Every operation is recorded.</p><AdminCampaignTable rows={campaigns.map((campaign) => ({ id: campaign.id, name: campaign.name, status: campaign.status, workspaceName: campaign.workspace.name, agentName: campaign.agent.name, totalLeads: campaign._count.leads, createdAt: campaign.createdAt.toISOString() }))} /></>;
}
