"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

type Row = { id: string; name: string; phone: string; email: string | null; status: string; doNotCall: boolean; workspaceName: string; createdAt: string };
const statuses = ["NEW", "CONTACTED", "INTERESTED", "CALL_BACK", "BOOKED", "WON", "LOST", "DO_NOT_CALL"];

export default function AdminLeadTable({ rows }: { rows: Row[] }) {
  const router = useRouter(); const [busy, setBusy] = useState<string | null>(null); const [notice, setNotice] = useState<string | null>(null); const [error, setError] = useState<string | null>(null);
  async function update(id: string, body: { status?: string; doNotCall?: boolean }) {
    setBusy(id); setError(null); setNotice(null);
    try { const response = await fetch(`/api/admin/leads/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }); const data = await response.json() as { error?: string }; if (!response.ok) throw new Error(data.error || "Lead update failed."); setNotice("Lead updated and audit logged."); router.refresh(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Lead update failed."); } finally { setBusy(null); }
  }
  return <>{notice && <p role="status" className="mt-4 rounded-lg bg-emerald-950/50 p-3 text-sm text-emerald-200">{notice}</p>}{error && <p role="alert" className="mt-4 rounded-lg bg-rose-950/50 p-3 text-sm text-rose-200">{error}</p>}<div className="mt-4 overflow-x-auto rounded-2xl border border-slate-800 bg-slate-900"><table className="w-full min-w-[900px] text-left text-sm"><thead className="text-[10px] uppercase tracking-wider text-slate-500"><tr>{["Lead", "Workspace", "Status", "DND", "Created"].map((x) => <th key={x} className="px-4 py-3">{x}</th>)}</tr></thead><tbody className="divide-y divide-slate-800">{rows.map((row) => <tr key={row.id}><td className="px-4 py-3"><p className="font-semibold">{row.name}</p><p className="text-xs text-slate-500">{row.phone} · {row.email || "No email"}</p></td><td className="px-4 py-3 text-slate-400">{row.workspaceName}</td><td className="px-4 py-3"><select disabled={busy === row.id} value={row.status} onChange={(event) => void update(row.id, { status: event.target.value })} className="rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-xs">{statuses.map((status) => <option key={status} value={status}>{status.replaceAll("_", " ")}</option>)}</select></td><td className="px-4 py-3"><button disabled={busy === row.id} onClick={() => void update(row.id, { doNotCall: !row.doNotCall })} className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${row.doNotCall ? "bg-rose-950 text-rose-200" : "bg-slate-800 text-slate-400"}`}>{row.doNotCall ? "DO NOT CALL" : "Allowed"}</button></td><td className="px-4 py-3 text-xs text-slate-500">{new Date(row.createdAt).toLocaleDateString("en-IN")}</td></tr>)}</tbody></table>{!rows.length && <p className="p-8 text-center text-sm text-slate-500">No leads found.</p>}</div></>;
}
