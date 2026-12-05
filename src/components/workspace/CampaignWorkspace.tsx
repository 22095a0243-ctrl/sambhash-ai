"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { AudioLines, CalendarClock, Check, Clock3, LoaderCircle, Pause, Play, Plus, RefreshCw, Users, X } from "lucide-react";
import { Button } from "@/components/ui/button";

type LeadOption = { id: string; name: string; phone: string; consentStatus: string; doNotCall: boolean; status: string };
type ListOption = { id: string; name: string; total: number; eligible: number };
type AgentOption = { id: string; name: string; status: string; language: string };
type Progress = { targets: number; attempts: number; completed: number; interested: number; callBack: number; notInterested: number; noAnswer: number };
type CampaignRow = {
  id: string; name: string; status: "DRAFT" | "SCHEDULED" | "RUNNING" | "PAUSED" | "COMPLETED" | "CANCELLED";
  callingStart: string; callingEnd: string; callingTimezone: string; callingDays: number[];
  concurrency: number; autoRetry: boolean; maxAttempts: number; createdAt: string;
  agent: { id: string; name: string; status: string };
  leadList: { id: string; name: string } | null;
  progress: Progress;
};
type Props = { initialLists: ListOption[]; initialAgents: AgentOption[]; initialLeads: LeadOption[]; initialCampaigns: CampaignRow[]; totalLeads: number };
const weekdays = [[1, "Mon"], [2, "Tue"], [3, "Wed"], [4, "Thu"], [5, "Fri"], [6, "Sat"], [0, "Sun"]] as const;

const statusStyle: Record<CampaignRow["status"], string> = {
  DRAFT: "bg-slate-100 text-slate-700", SCHEDULED: "bg-sky-50 text-sky-700", RUNNING: "bg-emerald-50 text-emerald-700",
  PAUSED: "bg-amber-50 text-amber-800", COMPLETED: "bg-indigo-50 text-indigo-700", CANCELLED: "bg-rose-50 text-rose-700",
};

export default function CampaignWorkspace({ initialLists, initialAgents, initialLeads, initialCampaigns, totalLeads }: Props) {
  const [lists, setLists] = useState(initialLists);
  const [agents] = useState(initialAgents);
  const [leads] = useState(initialLeads);
  const [campaigns, setCampaigns] = useState(initialCampaigns);
  const [campaignOpen, setCampaignOpen] = useState(false);
  const [listOpen, setListOpen] = useState(false);
  const [name, setName] = useState("");
  const [agentId, setAgentId] = useState("");
  const [listId, setListId] = useState("");
  const [listName, setListName] = useState("");
  const [selectedLeadIds, setSelectedLeadIds] = useState<string[]>([]);
  const [leadSearch, setLeadSearch] = useState("");
  const [callingStart, setCallingStart] = useState("10:00");
  const [callingEnd, setCallingEnd] = useState("19:00");
  const [callingTimezone, setCallingTimezone] = useState("Asia/Kolkata");
  const [callingDays, setCallingDays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [concurrency, setConcurrency] = useState(3);
  const [autoRetry, setAutoRetry] = useState(true);
  const [maxAttempts, setMaxAttempts] = useState(3);
  const [busy, setBusy] = useState(false);
  const [workingCampaignId, setWorkingCampaignId] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const filteredLeads = useMemo(() => {
    const query = leadSearch.trim().toLowerCase();
    return leads.filter((lead) => !query || lead.name.toLowerCase().includes(query) || lead.phone.includes(query));
  }, [leads, leadSearch]);

  useEffect(() => {
    let cancelled = false;
    const refresh = async () => {
      try {
        const response = await fetch("/api/campaigns", { cache: "no-store" });
        if (!response.ok) return;
        const body = (await response.json()) as { campaigns?: CampaignRow[] };
        if (!cancelled && body.campaigns) setCampaigns(body.campaigns);
      } catch { /* The current snapshot remains visible if polling is unavailable. */ }
    };
    const timer = window.setInterval(() => { void refresh(); }, 2500);
    return () => { cancelled = true; window.clearInterval(timer); };
  }, []);

  async function saveList(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/lead-lists", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: listName, leadIds: selectedLeadIds }) });
      const body = (await response.json()) as { list?: ListOption; error?: string };
      if (!response.ok || !body.list) throw new Error(body.error ?? "Could not create this list.");
      const eligible = leads.filter((lead) => selectedLeadIds.includes(lead.id) && lead.consentStatus === "CONSENTED" && !lead.doNotCall && lead.status !== "DO_NOT_CALL").length;
      const created = { ...body.list, eligible };
      setLists((current) => [created, ...current]); setListId(created.id); setListOpen(false); setListName(""); setSelectedLeadIds([]);
      setNotice(`List “${created.name}” created with ${created.total} leads.`);
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Could not create this list."); }
    finally { setBusy(false); }
  }

  async function saveCampaign(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/campaigns", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name, agentId, leadListId: listId, callingStart, callingEnd, callingTimezone, callingDays, concurrency, autoRetry, maxAttempts }) });
      const body = (await response.json()) as { campaign?: CampaignRow; error?: string };
      if (!response.ok || !body.campaign) throw new Error(body.error ?? "Could not create this campaign.");
      setCampaigns((current) => [{ ...body.campaign as CampaignRow, agent: agents.find((agent) => agent.id === agentId) ?? { id: agentId, name: "AI employee", status: "ACTIVE" }, leadList: lists.find((list) => list.id === listId) ?? null, progress: { targets: lists.find((list) => list.id === listId)?.eligible ?? 0, attempts: 0, completed: 0, interested: 0, callBack: 0, notInterested: 0, noAnswer: 0 } }, ...current]);
      setCampaignOpen(false); setName(""); setAgentId(""); setNotice("Campaign draft created.");
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Could not create this campaign."); }
    finally { setBusy(false); }
  }

  async function campaignAction(campaign: CampaignRow) {
    const action = campaign.status === "RUNNING" ? "pause" : campaign.status === "PAUSED" ? "resume" : "start";
    setWorkingCampaignId(campaign.id); setError(""); setNotice("");
    try {
      const response = await fetch(`/api/campaigns/${campaign.id}/action`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action }) });
      const body = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(body.error ?? `Could not ${action} this campaign.`);
      setCampaigns((current) => current.map((item) => item.id === campaign.id ? { ...item, status: action === "pause" ? "PAUSED" : "RUNNING" } : item));
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Campaign action failed."); }
    finally { setWorkingCampaignId(""); }
  }

  function toggleDay(day: number) {
    setCallingDays((current) => current.includes(day) ? current.filter((item) => item !== day) : [...current, day]);
  }

  return <>
    <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end"><div><p className="text-xs font-semibold uppercase tracking-[0.14em] text-indigo-600">Outbound calling</p><h1 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">Campaigns</h1><p className="mt-1 text-sm text-slate-500">Choose an AI employee, a lead list, and when calls may run.</p></div><div className="flex gap-2"><Button size="sm" variant="outline" onClick={() => setListOpen(true)}><Users className="h-4 w-4"/>Create lead list</Button><Button size="sm" onClick={() => setCampaignOpen(true)}><Plus className="h-4 w-4"/>New campaign</Button></div></div>
    <div className="mt-5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs leading-5 text-amber-900">Campaigns place real calls through Plivo when credentials and a secure AI audio-stream service are configured. The scheduler rechecks consent and Do Not Call status before dialing; Plivo call charges are separate from workspace credits.</div>
    {error && <p role="alert" className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-sm text-rose-700">{error}</p>}{notice && <p role="status" className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-sm text-emerald-800">{notice}</p>}

    {campaigns.length === 0 ? <section className="mt-6 rounded-2xl border border-dashed border-slate-300 bg-white px-4 py-16 text-center"><AudioLines className="mx-auto h-8 w-8 text-slate-300"/><h2 className="mt-3 text-sm font-semibold">No campaigns yet</h2><p className="mt-1 text-xs text-slate-500">Create a lead list and select an active AI employee to get started.</p><div className="mt-4 flex justify-center gap-2"><Button size="sm" variant="outline" onClick={() => setListOpen(true)}><Users className="h-4 w-4"/>Create list</Button><Button size="sm" onClick={() => setCampaignOpen(true)}><Plus className="h-4 w-4"/>New campaign</Button></div></section> : <section className="mt-6 space-y-4">{campaigns.map((campaign) => { const percentage = campaign.progress.targets ? Math.min(100, Math.round(campaign.progress.completed / campaign.progress.targets * 100)) : 0; const actionLabel = campaign.status === "RUNNING" ? "Pause" : campaign.status === "PAUSED" ? "Resume" : campaign.status === "DRAFT" || campaign.status === "SCHEDULED" ? "Start" : ""; return <article key={campaign.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start"><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><h2 className="text-sm font-semibold">{campaign.name}</h2><span className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${statusStyle[campaign.status]}`}>{campaign.status.toLowerCase()}</span></div><p className="mt-1.5 text-xs text-slate-500">{campaign.agent.name} <span className="px-1">·</span> {campaign.leadList?.name ?? "No list"}</p></div>{actionLabel && <Button size="sm" variant={campaign.status === "RUNNING" ? "outline" : "default"} disabled={workingCampaignId === campaign.id} onClick={() => void campaignAction(campaign)}>{workingCampaignId === campaign.id ? <LoaderCircle className="h-3.5 w-3.5 animate-spin"/> : campaign.status === "RUNNING" ? <Pause className="h-3.5 w-3.5"/> : campaign.status === "PAUSED" ? <Play className="h-3.5 w-3.5"/> : <Play className="h-3.5 w-3.5"/>}{actionLabel}</Button>}</div><div className="mt-5 grid gap-3 sm:grid-cols-3"><div className="flex items-center gap-2 text-xs text-slate-600"><CalendarClock className="h-4 w-4 text-slate-400"/><span>{campaign.callingStart}–{campaign.callingEnd} · {campaign.callingTimezone}</span></div><div className="flex items-center gap-2 text-xs text-slate-600"><Users className="h-4 w-4 text-slate-400"/><span>Concurrency {campaign.concurrency}</span></div><div className="flex items-center gap-2 text-xs text-slate-600"><RefreshCw className="h-4 w-4 text-slate-400"/><span>{campaign.autoRetry ? `Auto-retry · ${campaign.maxAttempts} attempts max` : "Auto-retry off"}</span></div></div><div className="mt-5"><div className="flex items-center justify-between text-xs"><span className="font-semibold text-slate-700">Live progress</span><span className="tabular-nums text-slate-500">{campaign.progress.completed} / {campaign.progress.targets} leads · {campaign.progress.attempts} attempts</span></div><div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-indigo-600 transition-all" style={{ width: `${percentage}%` }}/></div><div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[10px] text-slate-500"><span>Interested {campaign.progress.interested}</span><span>Call back {campaign.progress.callBack}</span><span>Not interested {campaign.progress.notInterested}</span><span>No answer {campaign.progress.noAnswer}</span></div></div></article>; })}</section>}

    {campaignOpen && <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4"><section role="dialog" aria-modal="true" aria-labelledby="campaign-title" className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl sm:p-6"><div className="flex items-start justify-between"><div><p className="text-xs font-semibold uppercase tracking-wide text-indigo-600">Campaign setup</p><h2 id="campaign-title" className="mt-1 text-lg font-bold">New campaign</h2></div><button aria-label="Close" disabled={busy} onClick={() => setCampaignOpen(false)} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"><X className="h-4 w-4"/></button></div><form onSubmit={saveCampaign} className="mt-5 space-y-4"><label className="block text-xs font-semibold text-slate-700">Campaign name<input required minLength={2} maxLength={100} value={name} onChange={(event) => setName(event.target.value)} placeholder="December real estate enquiries" className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 px-3 text-sm font-normal"/></label><div className="grid gap-3 sm:grid-cols-2"><label className="text-xs font-semibold text-slate-700">AI employee<select required value={agentId} onChange={(event) => setAgentId(event.target.value)} className="mt-1.5 block h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm font-normal"><option value="">Select an active employee</option>{agents.map((agent) => <option key={agent.id} value={agent.id}>{agent.name} · {agent.language}</option>)}</select></label><label className="text-xs font-semibold text-slate-700">Lead list<select required value={listId} onChange={(event) => setListId(event.target.value)} className="mt-1.5 block h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm font-normal"><option value="">Select a list</option>{lists.map((list) => <option key={list.id} value={list.id}>{list.name} · {list.eligible}/{list.total} eligible</option>)}</select></label></div><div className="rounded-xl border border-slate-200 p-4"><h3 className="flex items-center gap-2 text-xs font-semibold text-slate-800"><Clock3 className="h-4 w-4 text-indigo-600"/>Calling window</h3><div className="mt-3 grid gap-3 sm:grid-cols-3"><label className="text-[11px] font-semibold text-slate-600">From<input type="time" required value={callingStart} onChange={(event) => setCallingStart(event.target.value)} className="mt-1.5 block h-9 w-full rounded-lg border border-slate-200 px-2 text-sm"/></label><label className="text-[11px] font-semibold text-slate-600">Until<input type="time" required value={callingEnd} onChange={(event) => setCallingEnd(event.target.value)} className="mt-1.5 block h-9 w-full rounded-lg border border-slate-200 px-2 text-sm"/></label><label className="text-[11px] font-semibold text-slate-600">Timezone<select value={callingTimezone} onChange={(event) => setCallingTimezone(event.target.value)} className="mt-1.5 block h-9 w-full rounded-lg border border-slate-200 bg-white px-2 text-xs"><option value="Asia/Kolkata">Asia/Kolkata</option><option value="Asia/Dubai">Asia/Dubai</option><option value="Europe/London">Europe/London</option><option value="America/New_York">America/New_York</option><option value="America/Los_Angeles">America/Los_Angeles</option></select></label></div><div className="mt-3 flex flex-wrap gap-1.5">{weekdays.map(([day, label]) => <button key={day} type="button" aria-pressed={callingDays.includes(day)} onClick={() => toggleDay(day)} className={`h-8 rounded-lg border px-2.5 text-[11px] font-semibold ${callingDays.includes(day) ? "border-indigo-200 bg-indigo-50 text-indigo-700" : "border-slate-200 text-slate-500"}`}>{label}</button>)}</div></div><div className="grid gap-3 sm:grid-cols-2"><label className="text-xs font-semibold text-slate-700">Concurrency<select value={concurrency} onChange={(event) => setConcurrency(Number(event.target.value))} className="mt-1.5 block h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm font-normal">{[1, 2, 3, 5, 10, 15, 25].map((value) => <option key={value} value={value}>{value} calls at once</option>)}</select></label><label className="text-xs font-semibold text-slate-700">Maximum attempts<select value={maxAttempts} onChange={(event) => setMaxAttempts(Number(event.target.value))} disabled={!autoRetry} className="mt-1.5 block h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm font-normal">{[1, 2, 3, 4, 5].map((value) => <option key={value} value={value}>{value} total attempt{value === 1 ? "" : "s"}</option>)}</select></label></div><label className="flex items-start gap-2.5 rounded-lg bg-slate-50 p-3 text-xs"><input type="checkbox" checked={autoRetry} onChange={(event) => setAutoRetry(event.target.checked)} className="mt-0.5 rounded border-slate-300 text-indigo-600"/><span><span className="font-semibold text-slate-800">Automatically retry no-answer calls</span><span className="mt-0.5 block text-slate-500">Retries wait one minute between attempts and stop at the maximum above.</span></span></label>{error && <p role="alert" className="text-xs text-rose-700">{error}</p>}<div className="flex justify-end gap-2"><Button type="button" variant="outline" disabled={busy} onClick={() => setCampaignOpen(false)}>Cancel</Button><Button type="submit" disabled={busy || agents.length === 0 || lists.length === 0}>{busy && <LoaderCircle className="h-4 w-4 animate-spin"/>}Save campaign</Button></div></form></section></div>}

    {listOpen && <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4"><section role="dialog" aria-modal="true" aria-labelledby="list-title" className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl sm:p-6"><div className="flex items-start justify-between"><div><p className="text-xs font-semibold uppercase tracking-wide text-indigo-600">Lead targeting</p><h2 id="list-title" className="mt-1 text-lg font-bold">Create a lead list</h2><p className="mt-1 text-xs text-slate-500">Only consented, non-DNC leads are eligible for the campaign.</p></div><button aria-label="Close" disabled={busy} onClick={() => setListOpen(false)} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"><X className="h-4 w-4"/></button></div><form onSubmit={saveList} className="mt-4"><label className="block text-xs font-semibold text-slate-700">List name<input required minLength={2} maxLength={80} value={listName} onChange={(event) => setListName(event.target.value)} placeholder="Consented website enquiries" className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 px-3 text-sm font-normal"/></label><div className="mt-4 flex items-center gap-2"><input value={leadSearch} onChange={(event) => setLeadSearch(event.target.value)} placeholder="Search leads" className="h-9 min-w-0 flex-1 rounded-lg border border-slate-200 px-3 text-xs"/><Button type="button" variant="outline" size="sm" onClick={() => setSelectedLeadIds(filteredLeads.map((lead) => lead.id))}>Select visible</Button></div><div className="mt-3 max-h-72 divide-y divide-slate-100 overflow-auto rounded-xl border border-slate-200">{filteredLeads.map((lead) => { const eligible = lead.consentStatus === "CONSENTED" && !lead.doNotCall && lead.status !== "DO_NOT_CALL"; return <label key={lead.id} className="flex cursor-pointer items-center gap-3 px-3 py-2.5 hover:bg-slate-50"><input type="checkbox" checked={selectedLeadIds.includes(lead.id)} onChange={(event) => setSelectedLeadIds((current) => event.target.checked ? [...current, lead.id] : current.filter((id) => id !== lead.id))} className="rounded border-slate-300 text-indigo-600"/><span className="min-w-0 flex-1"><span className="block truncate text-xs font-semibold">{lead.name}</span><span className="block text-[10px] text-slate-500">{lead.phone}</span></span><span className={`whitespace-nowrap text-[10px] ${eligible ? "text-emerald-700" : "text-amber-700"}`}>{eligible ? "Consented" : lead.doNotCall || lead.status === "DO_NOT_CALL" ? "Do-not-call" : "Consent needed"}</span></label>; })}{filteredLeads.length === 0 && <p className="px-4 py-8 text-center text-xs text-slate-500">No leads found.</p>}</div><div className="mt-2 flex items-center justify-between text-[10px] text-slate-500"><span>{selectedLeadIds.length} selected</span>{totalLeads > leads.length && <span>Showing latest {leads.length} of {totalLeads}</span>}</div>{error && <p role="alert" className="mt-3 text-xs text-rose-700">{error}</p>}<div className="mt-4 flex justify-end gap-2"><Button type="button" variant="outline" disabled={busy} onClick={() => setListOpen(false)}>Cancel</Button><Button type="submit" disabled={busy || !selectedLeadIds.length}>{busy ? <LoaderCircle className="h-4 w-4 animate-spin"/> : <Check className="h-4 w-4"/>}Save list</Button></div></form></section></div>}
  </>;
}
