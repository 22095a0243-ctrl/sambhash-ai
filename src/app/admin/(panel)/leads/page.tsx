import { prisma } from "@/lib/prisma";
import { requireAdminPage } from "@/lib/admin/server";
import AdminLeadTable from "@/components/admin/AdminLeadTable";

export default async function AdminLeadsPage() {
  await requireAdminPage(["ADMIN", "SUPERADMIN"]);
  const leads = await prisma.lead.findMany({ include: { workspace: { select: { name: true } } }, orderBy: { createdAt: "desc" }, take: 200 });
  return <><p className="text-xs font-bold uppercase tracking-[0.2em] text-indigo-300">CRM operations</p><h1 className="mt-2 text-3xl font-bold">Leads</h1><p className="mt-2 text-sm text-slate-400">Platform-wide lead directory. Status and Do Not Call updates are audited.</p><AdminLeadTable rows={leads.map((lead) => ({ id: lead.id, name: lead.name, phone: lead.phone, email: lead.email, status: lead.status, doNotCall: lead.doNotCall, workspaceName: lead.workspace.name, createdAt: lead.createdAt.toISOString() }))} /></>;
}
