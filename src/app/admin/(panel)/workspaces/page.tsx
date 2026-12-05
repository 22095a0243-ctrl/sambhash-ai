import { prisma } from "@/lib/prisma";
import { requireAdminPage } from "@/lib/admin/server";
import AdminWorkspacesTable, { type AdminWorkspaceRow } from "@/components/admin/AdminWorkspacesTable";

export default async function AdminWorkspacesPage() {
  const admin = await requireAdminPage(["SUPPORT", "ADMIN", "SUPERADMIN"]);
  const workspaces = await prisma.workspace.findMany({
    include: { owner: { select: { name: true, email: true } }, _count: { select: { users: true, leads: true, campaigns: true, callAttempts: true } }, adminControl: { select: { suspendedAt: true, reason: true } } },
    orderBy: { createdAt: "desc" },
    take: 100,
  });
  const rows: AdminWorkspaceRow[] = workspaces.map((workspace) => ({
    id: workspace.id,
    name: workspace.name,
    slug: workspace.slug,
    createdAt: workspace.createdAt.toISOString(),
    creditBalance: workspace.creditBalance.toString(),
    ownerName: workspace.owner.name,
    ownerEmail: workspace.owner.email,
    users: workspace._count.users,
    leads: workspace._count.leads,
    campaigns: workspace._count.campaigns,
    calls: workspace._count.callAttempts,
    suspendedAt: workspace.adminControl?.suspendedAt?.toISOString() ?? null,
    suspensionReason: workspace.adminControl?.reason ?? null,
  }));
  return <><p className="text-xs font-bold uppercase tracking-[0.2em] text-indigo-300">Customer accounts</p><h1 className="mt-2 text-3xl font-bold">Workspaces</h1><p className="mt-2 text-sm text-slate-400">Workspace directory, owner, usage, credit balance, and suspension status.</p><AdminWorkspacesTable rows={rows} canManage={admin.role !== "SUPPORT"} /></>;
}
