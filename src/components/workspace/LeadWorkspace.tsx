"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, ContactRound, LoaderCircle, Plus, Search, Trash2, Upload, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { LEAD_STATUSES, LEAD_STATUS_LABELS, normalizeToE164, type LeadStatusValue } from "@/lib/leads";
import type { LeadRow } from "@/types/leads";

type Props = { initialLeads: LeadRow[]; initialTotal: number; initialStatusCounts: Record<string, number> };
type LeadResponse = { leads: LeadRow[]; total: number; page: number; pageSize: number; counts: Record<string, number> };

const badgeClasses: Record<LeadStatusValue, string> = {
  NEW: "bg-slate-100 text-slate-700",
  CONTACTED: "bg-sky-50 text-sky-700",
  INTERESTED: "bg-violet-50 text-violet-700",
  CALL_BACK: "bg-amber-50 text-amber-800",
  BOOKED: "bg-cyan-50 text-cyan-800",
  WON: "bg-emerald-50 text-emerald-700",
  LOST: "bg-rose-50 text-rose-700",
  DO_NOT_CALL: "bg-slate-200 text-slate-700",
};

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Asia/Kolkata" }).format(new Date(value));
}

export default function LeadWorkspace({ initialLeads, initialTotal, initialStatusCounts }: Props) {
  const router = useRouter();
  const [leads, setLeads] = useState(initialLeads);
  const [total, setTotal] = useState(initialTotal);
  const [statusCounts, setStatusCounts] = useState(initialStatusCounts);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [status, setStatus] = useState<LeadStatusValue | "ALL">("ALL");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [addOpen, setAddOpen] = useState(false);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [company, setCompany] = useState("");
  const [source, setSource] = useState("");
  const [countryCode, setCountryCode] = useState("+91");

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(search.trim()), 250);
    return () => window.clearTimeout(timer);
  }, [search]);

  const loadLeads = useCallback(async () => {
    setLoading(true);
    setError("");
    const params = new URLSearchParams({ search: debouncedSearch, status, page: String(page) });
    try {
      const response = await fetch(`/api/leads?${params.toString()}`);
      const body = (await response.json()) as LeadResponse | { error?: string };
      if (!response.ok || !("leads" in body)) {
        setError("error" in body && body.error ? body.error : "Could not load leads.");
        return;
      }
      setLeads(body.leads);
      setTotal(body.total);
      setStatusCounts(body.counts);
      setSelected([]);
      const lastPage = Math.max(1, Math.ceil(body.total / 50));
      if (page > lastPage) setPage(lastPage);
    } catch {
      setError("Could not load leads. Check your connection and retry.");
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, status, page]);

  useEffect(() => {
    const timer = window.setTimeout(() => { void loadLeads(); }, 0);
    return () => window.clearTimeout(timer);
  }, [loadLeads]);

  const pageCount = Math.max(1, Math.ceil(total / 50));
  const allSelected = leads.length > 0 && leads.every((lead) => selected.includes(lead.id));
  const stats = useMemo(() => ({
    total: Object.values(statusCounts).reduce((sum, value) => sum + value, 0),
    active: Object.entries(statusCounts).filter(([key]) => !["WON", "LOST", "DO_NOT_CALL"].includes(key)).reduce((sum, [, value]) => sum + value, 0),
    booked: statusCounts.BOOKED ?? 0,
    dnc: statusCounts.DO_NOT_CALL ?? 0,
  }), [statusCounts]);

  async function bulk(action: { type: "status"; status: LeadStatusValue } | { type: "delete" }) {
    if (!selected.length) return;
    if (action.type === "delete" && !window.confirm(`Delete ${selected.length} selected leads? This cannot be undone.`)) return;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/leads/bulk", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ids: selected, action }) });
      const body = (await response.json()) as { updated?: number; error?: string };
      if (!response.ok) throw new Error(body.error ?? "Bulk action failed.");
      setNotice(`${body.updated ?? 0} lead${body.updated === 1 ? "" : "s"} updated.`);
      await loadLeads();
      router.refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Bulk action failed.");
    } finally {
      setSaving(false);
    }
  }

  async function createLead(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");
    const normalized = normalizeToE164(phone, countryCode);
    if (!normalized) {
      setError("Enter a valid phone number. Include a country code or choose the default country.");
      setSaving(false);
      return;
    }
    try {
      const response = await fetch("/api/leads", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name, phone: normalized, email, company, source, defaultCountryCode: countryCode }) });
      const body = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(body.error ?? "Could not add lead.");
      setNotice("Lead added.");
      setAddOpen(false);
      setName(""); setPhone(""); setEmail(""); setCompany(""); setSource("");
      setPage(1);
      await loadLeads();
      router.refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not add lead.");
    } finally {
      setSaving(false);
    }
  }

  return <>
    <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end"><div><p className="text-xs font-semibold uppercase tracking-[0.14em] text-indigo-600">Customer pipeline</p><h1 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">Leads</h1><p className="mt-1 text-sm text-slate-500">Search, qualify, and keep every follow-up moving.</p></div><div className="flex flex-wrap gap-2"><Link href="/workspace/leads/import" className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700 hover:bg-slate-50"><Upload className="h-4 w-4"/>Import CSV</Link><Button size="sm" onClick={() => setAddOpen(true)}><Plus className="h-4 w-4"/>Add lead</Button></div></div>
    <div className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{[["Total leads", stats.total], ["Active pipeline", stats.active], ["Booked", stats.booked], ["Do-not-call", stats.dnc]].map(([label, value]) => <div key={label} className="rounded-xl border border-slate-200 bg-white px-4 py-3.5"><p className="text-xs font-medium text-slate-500">{label}</p><p className="mt-1 text-xl font-bold tabular-nums">{value}</p></div>)}</div>
    {error && <p role="alert" className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-sm text-rose-700">{error}</p>}{notice && <p role="status" className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-sm text-emerald-800">{notice}</p>}
    <section className="mt-5 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="flex flex-col gap-3 border-b border-slate-100 p-4 sm:flex-row sm:items-center">
        <label className="relative min-w-0 flex-1"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"/><input aria-label="Search leads" value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} placeholder="Search name, phone, company, or email" className="h-10 w-full rounded-lg border border-slate-200 pl-9 pr-3 text-sm outline-none placeholder:text-slate-400 focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100"/></label>
        <select aria-label="Filter by lead status" value={status} onChange={(event) => { setStatus(event.target.value as LeadStatusValue | "ALL"); setPage(1); }} className="h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700"><option value="ALL">All statuses</option>{LEAD_STATUSES.map((item) => <option key={item} value={item}>{LEAD_STATUS_LABELS[item]}</option>)}</select>
        <span className="text-xs text-slate-500">{total} result{total === 1 ? "" : "s"}</span>
      </div>
      {selected.length > 0 && <div className="flex flex-wrap items-center gap-2 border-b border-indigo-100 bg-indigo-50/60 px-4 py-3"><span className="mr-1 text-xs font-semibold text-indigo-900">{selected.length} selected</span><select aria-label="Set selected leads status" defaultValue="" onChange={(event) => { const value = event.target.value as LeadStatusValue; if (value) void bulk({ type: "status", status: value }); event.currentTarget.value = ""; }} disabled={saving} className="h-8 rounded-lg border border-indigo-200 bg-white px-2 text-xs font-medium"><option value="" disabled>Set status…</option>{LEAD_STATUSES.map((item) => <option key={item} value={item}>{LEAD_STATUS_LABELS[item]}</option>)}</select><Button variant="outline" size="sm" disabled={saving} onClick={() => void bulk({ type: "status", status: "DO_NOT_CALL" })}>Mark do-not-call</Button><Button variant="ghost" size="sm" disabled={saving} onClick={() => void bulk({ type: "delete" })}><Trash2 className="h-3.5 w-3.5"/>Delete</Button><button onClick={() => setSelected([])} className="ml-auto inline-flex items-center gap-1 text-xs text-indigo-700 hover:text-indigo-900"><X className="h-3.5 w-3.5"/>Clear</button></div>}
      <div className="overflow-x-auto"><table className="w-full min-w-[840px] text-left text-sm"><thead className="bg-slate-50/80 text-[10px] font-bold uppercase tracking-[0.12em] text-slate-500"><tr><th className="w-10 px-4 py-3"><input type="checkbox" aria-label="Select all visible leads" checked={allSelected} onChange={(event) => setSelected(event.target.checked ? leads.map((lead) => lead.id) : [])} className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"/></th><th className="px-3 py-3">Lead</th><th className="px-3 py-3">Company</th><th className="px-3 py-3">Status</th><th className="px-3 py-3">Source</th><th className="px-3 py-3">Added</th><th className="w-8 px-3 py-3"/></tr></thead><tbody className="divide-y divide-slate-100">{loading ? <tr><td colSpan={7} className="px-5 py-16 text-center text-sm text-slate-500"><LoaderCircle className="mx-auto mb-2 h-5 w-5 animate-spin text-indigo-500"/>Loading leads…</td></tr> : leads.length === 0 ? <tr><td colSpan={7} className="px-5 py-16 text-center"><ContactRound className="mx-auto h-8 w-8 text-slate-300"/><p className="mt-3 text-sm font-semibold">No leads match these filters</p><p className="mt-1 text-xs text-slate-500">Try another search or add a lead.</p></td></tr> : leads.map((lead) => <tr key={lead.id} className="hover:bg-slate-50/70"><td className="px-4 py-3"><input type="checkbox" aria-label={`Select ${lead.name}`} checked={selected.includes(lead.id)} onChange={(event) => setSelected((prev) => event.target.checked ? [...prev, lead.id] : prev.filter((id) => id !== lead.id))} className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"/></td><td className="px-3 py-3"><Link href={`/workspace/leads/${lead.id}`} className="flex min-w-52 items-center gap-3"><span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-indigo-50 text-xs font-bold text-indigo-700">{lead.name.slice(0, 1).toUpperCase()}</span><span className="min-w-0"><span className="block truncate font-semibold text-slate-900 hover:text-indigo-700">{lead.name}</span><span className="block truncate text-xs text-slate-500">{lead.phone}{lead.email ? ` · ${lead.email}` : ""}</span></span></Link></td><td className="max-w-40 truncate px-3 py-3 text-slate-600">{lead.company || "—"}</td><td className="px-3 py-3"><span className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-semibold ${badgeClasses[lead.status]}`}>{LEAD_STATUS_LABELS[lead.status]}</span></td><td className="px-3 py-3 text-slate-600">{lead.source || "—"}</td><td className="whitespace-nowrap px-3 py-3 text-xs text-slate-500">{formatDate(lead.createdAt)}</td><td className="px-3 py-3"><Link aria-label={`Open ${lead.name}`} href={`/workspace/leads/${lead.id}`} className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"><ArrowRight className="h-4 w-4"/></Link></td></tr>)}</tbody></table></div>
      <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3"><p className="text-xs text-slate-500">Page {page} of {pageCount}</p><div className="flex gap-1"><Button variant="outline" size="sm" disabled={page <= 1 || loading} onClick={() => setPage((value) => value - 1)}><ArrowLeft className="h-3.5 w-3.5"/>Previous</Button><Button variant="outline" size="sm" disabled={page >= pageCount || loading} onClick={() => setPage((value) => value + 1)}>Next<ArrowRight className="h-3.5 w-3.5"/></Button></div></div>
    </section>
    {addOpen && <div role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !saving) setAddOpen(false); }} className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4"><div role="dialog" aria-modal="true" aria-labelledby="add-lead-title" className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl sm:p-6"><div className="flex items-start justify-between"><div><h2 id="add-lead-title" className="text-lg font-bold">Add a lead</h2><p className="mt-1 text-xs text-slate-500">Phone numbers are saved in E.164 format.</p></div><button aria-label="Close" disabled={saving} onClick={() => setAddOpen(false)} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"><X className="h-4 w-4"/></button></div><form onSubmit={createLead} className="mt-5 space-y-3.5"><label className="block text-xs font-semibold text-slate-700">Name<input autoFocus required value={name} onChange={(event) => setName(event.target.value)} maxLength={120} className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 px-3 text-sm font-normal"/></label><div><label htmlFor="lead-phone" className="block text-xs font-semibold text-slate-700">Phone</label><div className="mt-1.5 flex gap-2"><select aria-label="Default country code" value={countryCode} onChange={(event) => setCountryCode(event.target.value)} className="h-10 rounded-lg border border-slate-200 bg-white px-2 text-sm"><option value="+91">India +91</option><option value="+1">US/Canada +1</option><option value="+44">UK +44</option><option value="+61">Australia +61</option></select><input id="lead-phone" required value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="98765 43210 or +91…" className="h-10 min-w-0 flex-1 rounded-lg border border-slate-200 px-3 text-sm font-normal"/></div></div><label className="block text-xs font-semibold text-slate-700">Email<input type="email" value={email} onChange={(event) => setEmail(event.target.value)} maxLength={254} className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 px-3 text-sm font-normal"/></label><div className="grid gap-3 sm:grid-cols-2"><label className="block text-xs font-semibold text-slate-700">Company<input value={company} onChange={(event) => setCompany(event.target.value)} maxLength={160} className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 px-3 text-sm font-normal"/></label><label className="block text-xs font-semibold text-slate-700">Source<input value={source} onChange={(event) => setSource(event.target.value)} maxLength={120} placeholder="Website, referral…" className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 px-3 text-sm font-normal"/></label></div><div className="flex justify-end gap-2 pt-2"><Button type="button" variant="outline" disabled={saving} onClick={() => setAddOpen(false)}>Cancel</Button><Button type="submit" disabled={saving}>{saving && <LoaderCircle className="h-4 w-4 animate-spin"/>}Save lead</Button></div></form></div></div>}
  </>;
}
