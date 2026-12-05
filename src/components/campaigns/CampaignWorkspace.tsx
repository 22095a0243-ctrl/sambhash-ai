"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { AlertCircle, ArrowLeft, CalendarClock, Loader2, PhoneCall, Plus, Users } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

export interface CampaignRecord { id: string; name: string; status: string; language: string | null; scheduled_at: string | null; created_at: string; agent_id: string | null }
export interface CampaignContact { id: string; name: string; phone: string; consent_status: "unknown" | "consented" | "withdrawn"; do_not_call: boolean }
export interface CampaignAgent { id: string; name: string; status: string }

export default function CampaignWorkspace({ organizationId, campaigns: initialCampaigns, contacts, agents, targetCounts: initialTargetCounts }: { organizationId: string; campaigns: CampaignRecord[]; contacts: CampaignContact[]; agents: CampaignAgent[]; targetCounts: Record<string, number> }) {
  const [campaigns, setCampaigns] = useState(initialCampaigns);
  const [targetCounts, setTargetCounts] = useState(initialTargetCounts);
  const [formOpen, setFormOpen] = useState(false);
  const [name, setName] = useState("");
  const [agentId, setAgentId] = useState("");
  const [language, setLanguage] = useState("English");
  const [script, setScript] = useState("");
  const [scheduledAt, setScheduledAt] = useState("");
  const [selectedContacts, setSelectedContacts] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  function toggleContact(id: string) { setSelectedContacts((current) => current.includes(id) ? current.filter((value) => value !== id) : [...current, id]); }

  async function saveCampaign(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(null); setNotice(null);
    const supabase = createClient();
    if (!supabase) return setError("Supabase is not configured.");
    setLoading(true);
    try {
      const { data, error: rpcError } = await supabase.rpc("create_campaign_draft", {
        p_organization_id: organizationId,
        p_name: name.trim(),
        p_agent_id: agentId || null,
        p_language: language.trim() || null,
        p_script: script.trim() || null,
        p_scheduled_at: scheduledAt ? new Date(scheduledAt).toISOString() : null,
        p_contact_ids: selectedContacts,
      });
      if (rpcError) throw rpcError;
      const result = data as { campaign_id: string; added_contacts: number; excluded_contacts: number };
      const { data: freshCampaign, error: campaignError } = await supabase.from("campaigns").select("*").eq("id", result.campaign_id).single();
      if (campaignError) throw campaignError;
      setCampaigns((current) => [freshCampaign as CampaignRecord, ...current]);
      setTargetCounts((current) => ({ ...current, [result.campaign_id]: result.added_contacts }));
      setNotice(`${result.added_contacts} consented contact${result.added_contacts === 1 ? "" : "s"} added${result.excluded_contacts ? `; ${result.excluded_contacts} excluded because consent was not confirmed or the number is on the Do Not Call list` : ""}.`);
      setName(""); setAgentId(""); setLanguage("English"); setScript(""); setScheduledAt(""); setSelectedContacts([]); setFormOpen(false);
    } catch {
      setError("Campaign could not be saved. Confirm the migration is applied and your organization role allows campaign management.");
    } finally { setLoading(false); }
  }

  return <main className="min-h-screen bg-[#FAFAFC] text-slate-900"><header className="border-b border-slate-200 bg-white"><div className="mx-auto max-w-7xl px-4 py-4 sm:px-6 lg:px-8"><Link href="/dashboard" className="inline-flex items-center gap-2 text-sm font-semibold text-slate-700"><ArrowLeft className="h-4 w-4" /> Workspace</Link></div></header><section className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8"><div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end"><div><p className="text-sm font-semibold text-indigo-600">Outbound calling</p><h1 className="mt-1 text-3xl font-bold tracking-tight">Campaigns</h1><p className="mt-2 text-sm text-slate-500">Prepare contact lists and calling scripts for a configured provider.</p></div><button onClick={() => setFormOpen((open) => !open)} className="inline-flex w-fit items-center gap-2 rounded-lg bg-indigo-600 px-3 py-2 text-sm font-semibold text-white hover:bg-indigo-700"><Plus className="h-4 w-4" /> New campaign</button></div>
      <div className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-900">Campaigns can be saved or scheduled. No calls are initiated here; a provider adapter and a fresh consent / Do Not Call check are required before execution.</div>
      {error && <p role="alert" className="mt-4 flex gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700"><AlertCircle className="h-4 w-4 shrink-0" />{error}</p>}{notice && <p role="status" className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}
      {formOpen && <form onSubmit={saveCampaign} className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><div className="grid gap-4 md:grid-cols-2"><label className="text-xs font-semibold text-slate-700">Campaign name<input required value={name} onChange={(event) => setName(event.target.value)} className="mt-1.5 block w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm font-normal" /></label><label className="text-xs font-semibold text-slate-700">AI agent<select value={agentId} onChange={(event) => setAgentId(event.target.value)} className="mt-1.5 block w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm font-normal"><option value="">No agent selected</option>{agents.map((agent) => <option key={agent.id} value={agent.id}>{agent.name} ({agent.status})</option>)}</select></label><label className="text-xs font-semibold text-slate-700">Language<input value={language} onChange={(event) => setLanguage(event.target.value)} className="mt-1.5 block w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm font-normal" /></label><label className="text-xs font-semibold text-slate-700">Schedule (optional)<input type="datetime-local" value={scheduledAt} onChange={(event) => setScheduledAt(event.target.value)} className="mt-1.5 block w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm font-normal" /></label><label className="text-xs font-semibold text-slate-700 md:col-span-2">Calling script / campaign objective<textarea rows={4} value={script} onChange={(event) => setScript(event.target.value)} className="mt-1.5 block w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm font-normal" /></label></div>
        <fieldset className="mt-5"><legend className="text-xs font-semibold uppercase tracking-wide text-slate-600">Select contacts</legend><p className="mt-1 text-xs text-slate-500">Only contacts currently marked consented and not Do Not Call will be added.</p><div className="mt-3 max-h-64 divide-y divide-slate-100 overflow-y-auto rounded-lg border border-slate-200">{contacts.length === 0 ? <p className="p-4 text-sm text-slate-500">Add contacts first.</p> : contacts.map((contact) => { const eligible = contact.consent_status === "consented" && !contact.do_not_call; return <label key={contact.id} className={`flex items-center gap-3 px-3 py-2.5 text-sm ${eligible ? "cursor-pointer" : "cursor-not-allowed bg-slate-50 text-slate-400"}`}><input type="checkbox" disabled={!eligible} checked={selectedContacts.includes(contact.id)} onChange={() => toggleContact(contact.id)} className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500" /><span className="min-w-0 flex-1 truncate font-medium">{contact.name} <span className="font-normal text-slate-500">{contact.phone}</span></span><span className="text-[11px]">{eligible ? "Consented" : contact.do_not_call ? "Do Not Call" : "Consent unknown"}</span></label>; })}</div></fieldset>
        <div className="mt-4 flex justify-end gap-2"><button type="button" onClick={() => setFormOpen(false)} className="rounded-lg px-3 py-2 text-sm text-slate-600 hover:bg-slate-50">Cancel</button><button disabled={loading} className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">{loading && <Loader2 className="h-4 w-4 animate-spin" />}{scheduledAt ? "Schedule campaign" : "Save draft"}</button></div></form>}
      {campaigns.length === 0 ? <div className="mt-6 rounded-2xl border border-slate-200 bg-white px-4 py-16 text-center"><PhoneCall className="mx-auto h-9 w-9 text-slate-300" /><p className="mt-3 font-semibold">No campaigns yet</p><p className="mt-1 text-sm text-slate-500">Create a draft to organize a consented contact list and calling script.</p></div> : <div className="mt-6 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"><div className="overflow-x-auto"><table className="w-full min-w-[650px] text-left text-sm"><thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500"><tr><th className="px-4 py-3">Campaign</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Targets</th><th className="px-4 py-3">Schedule</th><th className="px-4 py-3">Language</th></tr></thead><tbody className="divide-y divide-slate-100">{campaigns.map((campaign) => <tr key={campaign.id}><td className="px-4 py-3 font-semibold">{campaign.name}</td><td className="px-4 py-3"><span className="rounded-full bg-slate-100 px-2 py-1 text-[11px] font-semibold capitalize text-slate-600">{campaign.status}</span></td><td className="px-4 py-3"><span className="inline-flex items-center gap-1 text-slate-600"><Users className="h-3.5 w-3.5" />{targetCounts[campaign.id] ?? 0}</span></td><td className="px-4 py-3 text-xs text-slate-600">{campaign.scheduled_at ? <span className="inline-flex items-center gap-1"><CalendarClock className="h-3.5 w-3.5" />{new Date(campaign.scheduled_at).toLocaleString()}</span> : "Not scheduled"}</td><td className="px-4 py-3 text-slate-600">{campaign.language || "—"}</td></tr>)}</tbody></table></div></div>}
    </section></main>;
}
