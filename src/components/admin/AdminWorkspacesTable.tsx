"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Search, ShieldAlert } from "lucide-react";

export type AdminWorkspaceRow = { id: string; name: string; slug: string; createdAt: string; creditBalance: string; ownerName: string | null; ownerEmail: string | null; users: number; leads: number; campaigns: number; calls: number; suspendedAt: string | null; suspensionReason: string | null };

export default function AdminWorkspacesTable({ rows, canManage }: { rows: AdminWorkspaceRow[]; canManage: boolean }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [target, setTarget] = useState<AdminWorkspaceRow | null>(null);
  const [reason, setReason] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const filtered = useMemo(() => rows.filter((row) => `${row.name} ${row.slug} ${row.ownerName ?? ""} ${row.ownerEmail ?? ""}`.toLowerCase().includes(query.toLowerCase())), [rows, query]);

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!target) return;
    setBusy(true); setError(null); setNotice(null);
    try {
      const suspended = !target.suspendedAt;
      const response = await fetch(`/api/admin/workspaces/${target.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ suspended, reason }) });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error || "Unable to update workspace.");
      setNotice(`${target.name} ${suspended ? "suspended" : "unsuspended"}.`);
      setTarget(null); setReason(""); router.refresh();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to update workspace."); }
    finally { setBusy(false); }
  }

  return <>
    <div className="mt-5 flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-900 px-3"><Search className="h-4 w-4 text-slate-500" /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search workspace or owner" className="w-full bg-transparent py-3 text-sm outline-none placeholder:text-slate-500" /></div>
    {notice && <p role="status" className="mt-3 rounded-lg border border-emerald-900 bg-emerald-950/40 p-3 text-sm text-emerald-200">{notice}</p>}{error && <p role="alert" className="mt-3 rounded-lg border border-rose-900 bg-rose-950/40 p-3 text-sm text-rose-200">{error}</p>}
    <div className="mt-4 overflow-x-auto rounded-2xl border border-slate-800 bg-slate-900"><table className="w-full min-w-[900px] text-left text-sm"><thead className="bg-slate-900 text-[10px] uppercase tracking-wider text-slate-500"><tr>{["Workspace", "Owner", "Users / leads", "Campaigns / calls", "Credits", "Status", ""].map((label) => <th key={label} className="px-4 py-3">{label}</th>)}</tr></thead><tbody className="divide-y divide-slate-800">{filtered.map((row) => <tr key={row.id} className="hover:bg-slate-800/30"><td className="px-4 py-3"><p className="font-semibold">{row.name}</p><p className="mt-1 font-mono text-[10px] text-slate-500">{row.slug}</p></td><td className="px-4 py-3"><p>{row.ownerName || "—"}</p><p className="text-xs text-slate-500">{row.ownerEmail || "—"}</p></td><td className="px-4 py-3 text-slate-300">{row.users} / {row.leads}</td><td className="px-4 py-3 text-slate-300">{row.campaigns} / {row.calls}</td><td className="px-4 py-3 font-mono">₹{Number(row.creditBalance).toLocaleString("en-IN", { maximumFractionDigits: 4 })}</td><td className="px-4 py-3"><span className={`rounded-full px-2.5 py-1 text-[10px] font-bold uppercase ${row.suspendedAt ? "bg-rose-950 text-rose-300" : "bg-emerald-950 text-emerald-300"}`}>{row.suspendedAt ? "Suspended" : "Active"}</span></td><td className="px-4 py-3 text-right">{canManage && <button onClick={() => { setTarget(row); setReason(""); }} className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-semibold hover:bg-slate-800">{row.suspendedAt ? "Unsuspend" : "Suspend"}</button>}</td></tr>)}</tbody></table>{filtered.length === 0 && <div className="p-10 text-center text-sm text-slate-500">No workspaces match your search.</div>}</div>
    {target && <div className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4"><form onSubmit={save} className="w-full max-w-md rounded-2xl border border-slate-700 bg-slate-900 p-5 shadow-2xl"><div className="flex items-center gap-2"><ShieldAlert className="h-5 w-5 text-amber-300" /><h2 className="font-semibold">{target.suspendedAt ? "Unsuspend" : "Suspend"} {target.name}</h2></div><p className="mt-2 text-sm text-slate-400">A reason is required and will be recorded in the audit log.</p><label className="mt-4 block text-xs font-semibold text-slate-300">Reason<textarea required minLength={5} maxLength={500} value={reason} onChange={(event) => setReason(event.target.value)} rows={3} className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-950 p-3 text-sm font-normal" /></label><div className="mt-4 flex justify-end gap-2"><button type="button" onClick={() => setTarget(null)} className="rounded-lg px-3 py-2 text-sm text-slate-400">Cancel</button><button disabled={busy} className="rounded-lg bg-indigo-500 px-4 py-2 text-sm font-semibold disabled:opacity-60">{busy ? "Saving..." : "Confirm"}</button></div></form></div>}
  </>;
}
