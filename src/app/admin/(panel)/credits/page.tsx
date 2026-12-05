import { prisma } from "@/lib/prisma";
import { requireAdminPage } from "@/lib/admin/server";
import AdminCreditsWorkspace, { type AdminCreditAccount, type AdminCreditEntry } from "@/components/admin/AdminCreditsWorkspace";

export default async function AdminCreditsPage() {
  await requireAdminPage(["ADMIN", "SUPERADMIN"]);
  const [workspaces, entries] = await Promise.all([
    prisma.workspace.findMany({ select: { id: true, name: true, creditBalance: true }, orderBy: { name: "asc" }, take: 500 }),
    prisma.creditLedger.findMany({ include: { workspace: { select: { name: true } } }, orderBy: { createdAt: "desc" }, take: 100 }),
  ]);
  const accounts: AdminCreditAccount[] = workspaces.map((workspace) => ({ id: workspace.id, name: workspace.name, balance: workspace.creditBalance.toString() }));
  const rows: AdminCreditEntry[] = entries.map((entry) => ({ id: entry.id, workspaceName: entry.workspace.name, kind: entry.kind, amount: entry.amount.toString(), balanceAfter: entry.balanceAfter.toString(), description: entry.description, createdAt: entry.createdAt.toISOString() }));
  return <><p className="text-xs font-bold uppercase tracking-[0.2em] text-indigo-300">Billing controls</p><h1 className="mt-2 text-3xl font-bold">Credits</h1><p className="mt-2 text-sm text-slate-400">Manual changes require a reason and update the wallet and ledger in one transaction.</p><AdminCreditsWorkspace accounts={accounts} entries={rows} /></>;
}
