import { requireAdminPage } from "@/lib/admin/server";
import AdminTeamWorkspace from "@/components/admin/AdminTeamWorkspace";

export default async function AdminTeamPage() {
  await requireAdminPage(["SUPERADMIN"]);
  return <><p className="text-xs font-bold uppercase tracking-[0.2em] text-indigo-300">Privileged access</p><h1 className="mt-2 text-3xl font-bold">Admin team</h1><p className="mt-2 text-sm text-slate-400">Only SUPERADMIN can invite or remove platform staff.</p><AdminTeamWorkspace /></>;
}
