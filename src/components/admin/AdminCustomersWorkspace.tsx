"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, ArrowLeft, Building2, Search, ShieldCheck, Users } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

export interface AdminCustomer { id: string; name: string; slug: string; status: string; created_at: string; members: number; contacts: number; campaigns: number; calls: number; credit_balance: number | string | null; owner: { name: string | null; email: string | null; phone: string | null } | null }

export default function AdminCustomersWorkspace({ customers: initialCustomers, total }: { customers: AdminCustomer[]; total: number }) {
  const router = useRouter();
  const [customers, setCustomers] = useState(initialCustomers);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [selected, setSelected] = useState<AdminCustomer | null>(null);
  const [nextStatus, setNextStatus] = useState("suspended");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const filtered = useMemo(() => customers.filter((customer) => (statusFilter === "all" || customer.status === statusFilter) && `${customer.name} ${customer.slug} ${customer.owner?.name || ""} ${customer.owner?.email || ""}`.toLowerCase().includes(search.trim().toLowerCase())), [customers, search, statusFilter]);

  async function updateStatus(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!selected) return;
    setError(null); setNotice(null);
    const supabase = createClient(); if (!supabase) return setError("Supabase is not configured.");
    setBusy(true);
    try {
      const { error: actionError } = await supabase.rpc("admin_set_organization_status", {
        p_organization_id: selected.id,
        p_status: nextStatus,
        p_reason: reason.trim(),
        p_request_id: `org-status:${crypto.randomUUID()}`,
      });
      if (actionError) throw actionError;
      setCustomers((current) => current.map((customer) => customer.id === selected.id ? { ...customer, status: nextStatus } : customer));
      setNotice(`${selected.name} is now ${nextStatus}. The action was recorded in the audit log.`);
      setSelected(null); setReason(""); router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The account status could not be changed.");
    } finally { setBusy(false); }
  }

  return <main className="min-h-screen bg-slate-950 text-slate-100"><header className="border-b border-slate-800 bg-slate-900"><div className="mx-auto max-w-7xl px-4 py-4 sm:px-6 lg:px-8"><Link href="/admin/dashboard" className="inline-flex items-center gap-2 text-sm font-semibold text-slate-300"><ArrowLeft className="h-4 w-4" /> Platform overview</Link></div></header><section className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8"><p className="text-sm font-semibold text-indigo-300">Customer operations</p><div className="mt-1 flex flex-wrap items-end justify-between gap-3"><div><h1 className="text-3xl font-bold">Organizations</h1><p className="mt-2 text-sm text-slate-400">{total} registered organizations. Suspension blocks new organization operations.</p></div><span className="rounded-full border border-slate-700 px-3 py-1.5 text-xs text-slate-400">First 100 results</span></div>
    {error && <p role="alert" className="mt-4 flex gap-2 rounded-lg border border-rose-900 bg-rose-950/50 p-3 text-sm text-rose-200"><AlertCircle className="h-4 w-4 shrink-0" />{error}</p>}{notice && <p role="status" className="mt-4 rounded-lg border border-emerald-900 bg-emerald-950/50 p-3 text-sm text-emerald-200">{notice}</p>}
    <div className="mt-6 flex flex-col gap-3 sm:flex-row"><div className="relative flex-1"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search organization or owner..." className="w-full rounded-lg border border-slate-700 bg-slate-900 py-2.5 pl-9 pr-3 text-sm text-white outline-none focus:border-indigo-500" /></div><select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2.5 text-sm text-slate-200"><option value="all">All statuses</option><option value="pending">Pending</option><option value="active">Active</option><option value="suspended">Suspended</option><option value="closed">Closed</option></select></div>
    <div className="mt-5 overflow-hidden rounded-2xl border border-slate-800 bg-slate-900"><div className="overflow-x-auto"><table className="w-full min-w-[980px] text-left text-sm"><thead className="bg-slate-900 text-xs uppercase tracking-wide text-slate-500"><tr><th className="px-4 py-3">Organization</th><th className="px-4 py-3">Owner</th><th className="px-4 py-3">Members</th><th className="px-4 py-3">CRM / campaigns / calls</th><th className="px-4 py-3">Credits</th><th className="px-4 py-3">Status</th><th className="px-4 py-3" /></tr></thead><tbody className="divide-y divide-slate-800">{filtered.map((customer) => <tr key={customer.id} className="hover:bg-slate-800/40"><td className="px-4 py-3"><Link href={`/admin/customers/${customer.id}`} className="flex items-center gap-2 font-semibold hover:text-indigo-300"><Building2 className="h-4 w-4 text-indigo-400" />{customer.name}</Link><p className="mt-1 font-mono text-[11px] text-slate-500">{customer.id.slice(0, 8)} · joined {new Date(customer.created_at).toLocaleDateString()}</p></td><td className="px-4 py-3"><p>{customer.owner?.name || "—"}</p><p className="text-xs text-slate-500">{customer.owner?.email || "—"}</p></td><td className="px-4 py-3"><span className="inline-flex items-center gap-1"><Users className="h-3.5 w-3.5 text-slate-500" />{customer.members}</span></td><td className="px-4 py-3 text-xs text-slate-400">{customer.contacts} · {customer.campaigns} · {customer.calls}</td><td className="px-4 py-3 font-mono text-xs">₹{Number(customer.credit_balance || 0).toFixed(4)}</td><td className="px-4 py-3"><span className="rounded-full bg-slate-800 px-2 py-1 text-[11px] capitalize text-slate-300">{customer.status}</span></td><td className="px-4 py-3 text-right">{customer.status === "active" ? <button onClick={() => { setSelected(customer); setNextStatus("suspended"); }} className="inline-flex items-center gap-1 rounded-md border border-slate-700 px-2.5 py-1.5 text-xs font-semibold text-slate-300 hover:bg-slate-800"><ShieldCheck className="h-3.5 w-3.5" />Suspend</button> : <button onClick={() => { setSelected(customer); setNextStatus("active"); }} className="rounded-md border border-slate-700 px-2.5 py-1.5 text-xs font-semibold text-slate-300 hover:bg-slate-800">Reactivate</button>}</td></tr>)}</tbody></table></div>{filtered.length === 0 && <p className="p-10 text-center text-sm text-slate-500">No organizations match the current filters.</p>}</div>
    {selected && <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4"><form onSubmit={updateStatus} className="w-full max-w-md rounded-2xl border border-slate-700 bg-slate-900 p-5 shadow-2xl"><h2 className="text-lg font-semibold">{nextStatus === "suspended" ? "Suspend" : "Reactivate"} {selected.name}?</h2><p className="mt-2 text-sm leading-5 text-slate-400">This organization’s campaign and calling operations will follow its status immediately.</p><label className="mt-4 block text-xs font-semibold text-slate-300">Reason (required)<textarea minLength={5} required value={reason} onChange={(event) => setReason(event.target.value)} rows={3} className="mt-1.5 block w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm font-normal" /></label><div className="mt-4 flex justify-end gap-2"><button type="button" onClick={() => setSelected(null)} className="rounded-lg px-3 py-2 text-sm text-slate-400 hover:bg-slate-800">Cancel</button><button disabled={busy} className="rounded-lg bg-indigo-500 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">{busy ? "Saving..." : `Confirm ${nextStatus}`}</button></div></form></div>}
  </section></main>;
}
