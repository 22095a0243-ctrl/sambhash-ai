"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

type Row = { id: string; name: string; status: string; workspaceName: string; agentName: string; totalLeads: number; createdAt: string };

export default function AdminCampaignTable({ rows }: { rows: Row[] }) {
  const router = useRouter(); const [busy, setBusy] = useState<string | null>(null); const [notice, setNotice] = useState<string | null>(null); const [error, setError] = useState<string | null>(null);
  async function update(id: string, action: "pause" | "resume" | "cancel") {
    setBusy(id); setError(null); setNotice(null);
    try { const response = await fetch(`/api/admin/campaigns/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action }) }); const data = await response.json() as { error?: string }; if (!response.ok) throw new Error(data.error || "Campaign update failed."); setNotice(`Campaign ${action}d and audit logged.`); router.refresh(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Campaign update failed."); } finally { setBusy(null); }
  }
  return <>{notice && <p role="status" className="mt-4 rounded-lg bg-emerald-950/50 p-3 text-sm text-emerald-200">{notice}</p>}{error && <p role="alert" className="mt-4 rounded-lg bg-rose-950/50 p-3 text-sm text-rose-200">{error}</p>}<div className="mt-4 overflow-x-auto rounded-2xl border border-slate-800 bg-slate-900"><table className="w-full min-w-[950px] text-left text-sm"><thead className="text-[10px] uppercase tracking-wider text-slate-500"><tr>{["Campaign", "Workspace", "Agent", "Status", "Leads", "Created", "Actions"].map((x) => <th key={x} className="px-4 py-3">{x}</th>)}</tr></thead><tbody className="divide-y divide-slate-800">{rows.map((row) => <tr key={row.id}><td className="px-4 py-3 font-semibold">{row.name}</td><td className="px-4 py-3 text-slate-400">{row.workspaceName}</td><td className="px-4 py-3 text-slate-400">{row.agentName}</td><td className="px-4 py-3"><span className="rounded-full bg-slate-800 px-2 py-1 text-[10px] font-bold">{row.status}</span></td><td className="px-4 py-3">{row.totalLeads}</td><td className="px-4 py-3 text-xs text-slate-500">{new Date(row.createdAt).toLocaleDateString("en-IN")}</td><td className="px-4 py-3"><div className="flex gap-1">{row.status === "RUNNING" || row.status === "SCHEDULED" ? <button disabled={busy === row.id} onClick={() => void update(row.id, "pause")} className="rounded border border-slate-700 px-2 py-1 text-[10px]">Pause</button> : row.status === "PAUSED" ? <button disabled={busy === row.id} onClick={() => void update(row.id, "resume")} className="rounded border border-slate-700 px-2 py-1 text-[10px]">Resume</button> : null}{!["COMPLETED", "CANCELLED"].includes(row.status) && <button disabled={busy === row.id} onClick={() => void update(row.id, "cancel")} className="rounded border border-rose-900 px-2 py-1 text-[10px] text-rose-200">Cancel</button>}</div></td></tr>)}</tbody></table>{!rows.length && <p className="p-8 text-center text-sm text-slate-500">No campaigns found.</p>}</div></>;
}
