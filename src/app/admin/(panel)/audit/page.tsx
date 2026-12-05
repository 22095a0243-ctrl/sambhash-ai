import { requireAdminPage } from "@/lib/admin/server";
import AdminAuditTable from "@/components/admin/AdminAuditTable";

export default async function AdminAuditPage() {
  await requireAdminPage(["ADMIN", "SUPERADMIN"]);
  return <><p className="text-xs font-bold uppercase tracking-[0.2em] text-indigo-300">Security and operations</p><h1 className="mt-2 text-3xl font-bold">Audit log</h1><p className="mt-2 text-sm text-slate-400">Append-only record of privileged access and changes.</p><AdminAuditTable /></>;
}
