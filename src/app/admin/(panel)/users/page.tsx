import { prisma } from "@/lib/prisma";
import { requireAdminPage } from "@/lib/admin/server";
import AdminUsersTable, { type AdminUserRow } from "@/components/admin/AdminUsersTable";

export default async function AdminUsersPage() {
  const admin = await requireAdminPage(["SUPPORT", "ADMIN", "SUPERADMIN"]);
  const users = await prisma.user.findMany({
    select: { id: true, name: true, email: true, platformRole: true, role: true, workspaceId: true, createdAt: true, adminControl: { select: { isDisabled: true, forcePasswordResetAt: true } } },
    orderBy: { createdAt: "desc" },
    take: 100,
  });
  const rows: AdminUserRow[] = users.map((user) => ({ id: user.id, name: user.name, email: user.email, platformRole: user.platformRole, workspaceRole: user.role, workspaceId: user.workspaceId, createdAt: user.createdAt.toISOString(), disabled: user.adminControl?.isDisabled ?? false, resetPending: Boolean(user.adminControl?.forcePasswordResetAt) }));
  return <><p className="text-xs font-bold uppercase tracking-[0.2em] text-indigo-300">Identity and access</p><h1 className="mt-2 text-3xl font-bold">Users</h1><p className="mt-2 text-sm text-slate-400">Support can view account details. Admins can disable users or force staff password resets. Only SUPERADMIN can change staff roles.</p><AdminUsersTable rows={rows} role={admin.role} /></>;
}
