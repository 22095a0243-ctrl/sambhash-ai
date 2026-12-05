"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";
import type { AdminRole, PlatformRole } from "@/lib/admin/policy";

export type AdminUserRow = { id: string; name: string | null; email: string | null; platformRole: PlatformRole; workspaceRole: string; workspaceId: string | null; createdAt: string; disabled: boolean; resetPending: boolean };

export default function AdminUsersTable({ rows, role }: { rows: AdminUserRow[]; role: AdminRole }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const filtered = useMemo(() => rows.filter((row) => `${row.name ?? ""} ${row.email ?? ""} ${row.platformRole}`.toLowerCase().includes(query.toLowerCase())), [rows, query]);

  async function action(id: string, body: Record<string, string>) {
    setBusyId(id); setError(null); setNotice(null);
    try {
      const response = await fetch(`/api/admin/users/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error || "Action failed.");
      setNotice(body.action === "force_password_reset" ? "Reset link sent and active staff sessions revoked." : "User updated and action audited.");
      router.refresh();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Action failed."); }
    finally { setBusyId(null); }
  }

  return <>
    <div className="mt-5 flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-900 px-3"><Search className="h-4 w-4 text-slate-500" /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search name, email or role" className="w-full bg-transparent py-3 text-sm outline-none placeholder:text-slate-500" /></div>
    {notice && <p role="status" className="mt-3 rounded-lg border border-emerald-900 bg-emerald-950/40 p-3 text-sm text-emerald-200">{notice}</p>}{error && <p role="alert" className="mt-3 rounded-lg border border-rose-900 bg-rose-950/40 p-3 text-sm text-rose-200">{error}</p>}
    <div className="mt-4 overflow-x-auto rounded-2xl border border-slate-800 bg-slate-900"><table className="w-full min-w-[900px] text-left text-sm"><thead className="bg-slate-900 text-[10px] uppercase tracking-wider text-slate-500"><tr>{["User", "Platform role", "Workspace", "Status", "Joined", "Actions"].map((label) => <th key={label} className="px-4 py-3">{label}</th>)}</tr></thead><tbody className="divide-y divide-slate-800">{filtered.map((row) => <tr key={row.id}><td className="px-4 py-3"><p className="font-semibold">{row.name || "Unnamed user"}</p><p className="text-xs text-slate-500">{row.email || "No email"}</p></td><td className="px-4 py-3">{role === "SUPERADMIN" && row.platformRole !== "USER" ? <select disabled={busyId === row.id} value={row.platformRole} onChange={(event) => void action(row.id, { action: "role", role: event.target.value })} className="rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-xs"><option value="USER">USER</option><option value="SUPPORT">SUPPORT</option><option value="ADMIN">ADMIN</option><option value="SUPERADMIN">SUPERADMIN</option></select> : <span className="rounded-full bg-slate-800 px-2.5 py-1 text-[10px] font-bold text-slate-300">{row.platformRole}</span>}<p className="mt-1 text-[10px] text-slate-500">Workspace: {row.workspaceRole}</p></td><td className="px-4 py-3 font-mono text-xs text-slate-400">{row.workspaceId?.slice(0, 10) || "—"}</td><td className="px-4 py-3"><span className={row.disabled ? "text-rose-300" : "text-emerald-300"}>{row.disabled ? "Disabled" : "Enabled"}</span>{row.resetPending && <p className="text-[10px] text-amber-300">Reset required</p>}</td><td className="px-4 py-3 text-xs text-slate-400">{new Date(row.createdAt).toLocaleDateString("en-IN")}</td><td className="px-4 py-3"><div className="flex gap-2">{role !== "SUPPORT" && <><button disabled={busyId === row.id || row.platformRole !== "USER" && role !== "SUPERADMIN"} onClick={() => void action(row.id, { action: row.disabled ? "enable" : "disable" })} className="rounded-lg border border-slate-700 px-2.5 py-1.5 text-[11px] font-semibold disabled:opacity-50">{row.disabled ? "Enable" : "Disable"}</button>{row.platformRole !== "USER" && <button disabled={busyId === row.id} onClick={() => void action(row.id, { action: "force_password_reset" })} className="rounded-lg border border-slate-700 px-2.5 py-1.5 text-[11px] font-semibold disabled:opacity-50">Force reset</button>}</>}</div></td></tr>)}</tbody></table>{filtered.length === 0 && <div className="p-10 text-center text-sm text-slate-500">No users match your search.</div>}</div>
  </>;
}
