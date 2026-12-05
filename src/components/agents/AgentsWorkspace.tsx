"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { AlertCircle, ArrowLeft, Bot, Loader2, Plus, Sparkles } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

export interface AgentRecord {
  id: string;
  organization_id: string;
  name: string;
  description: string | null;
  voice: string | null;
  language: string | null;
  greeting: string | null;
  system_instructions: string | null;
  business_context: string | null;
  closing_message: string | null;
  status: "draft" | "active" | "archived";
  created_at: string;
}

export default function AgentsWorkspace({ organizationId, userId, initialAgents }: { organizationId: string; userId: string; initialAgents: AgentRecord[] }) {
  const [agents, setAgents] = useState(initialAgents);
  const [formOpen, setFormOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [language, setLanguage] = useState("English");
  const [voice, setVoice] = useState("");
  const [greeting, setGreeting] = useState("");
  const [instructions, setInstructions] = useState("");
  const [context, setContext] = useState("");
  const [closing, setClosing] = useState("");

  async function createAgent(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    const supabase = createClient();
    if (!supabase) return setError("Supabase is not configured.");
    setLoading(true);
    try {
      const { data, error: insertError } = await supabase.from("ai_agents").insert({
        organization_id: organizationId,
        created_by: userId,
        name: name.trim(),
        description: description.trim() || null,
        language: language.trim() || null,
        voice: voice.trim() || null,
        greeting: greeting.trim() || null,
        system_instructions: instructions.trim() || null,
        business_context: context.trim() || null,
        closing_message: closing.trim() || null,
        status: "draft",
        provider: "unconfigured",
      }).select("*").single();
      if (insertError) { setError(insertError.message); return; }
      if (data) setAgents((current) => [data as AgentRecord, ...current]);
      setName(""); setDescription(""); setVoice(""); setGreeting(""); setInstructions(""); setContext(""); setClosing(""); setFormOpen(false);
    } finally {
      setLoading(false);
    }
  }

  async function archiveAgent(agent: AgentRecord) {
    const supabase = createClient();
    if (!supabase) return;
    const nextStatus = agent.status === "archived" ? "draft" : "archived";
    const { error: updateError } = await supabase.from("ai_agents").update({ status: nextStatus, updated_at: new Date().toISOString() }).eq("id", agent.id).eq("organization_id", organizationId);
    if (updateError) setError(updateError.message);
    else setAgents((current) => current.map((item) => item.id === agent.id ? { ...item, status: nextStatus } : item));
  }

  return <main className="min-h-screen bg-[#FAFAFC] text-slate-900"><header className="border-b border-slate-200 bg-white"><div className="mx-auto max-w-7xl px-4 py-4 sm:px-6 lg:px-8"><Link href="/dashboard" className="inline-flex items-center gap-2 text-sm font-semibold text-slate-700"><ArrowLeft className="h-4 w-4" /> Workspace</Link></div></header><section className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8"><div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end"><div><p className="text-sm font-semibold text-indigo-600">Voice configuration</p><h1 className="mt-1 text-3xl font-bold tracking-tight">AI agents</h1><p className="mt-2 text-sm text-slate-500">Configure the behavior and context used by your calling workflows.</p></div><button onClick={() => setFormOpen((open) => !open)} className="inline-flex w-fit items-center gap-2 rounded-lg bg-indigo-600 px-3 py-2 text-sm font-semibold text-white hover:bg-indigo-700"><Plus className="h-4 w-4" /> New agent</button></div>
      <div className="mt-5 flex gap-2 rounded-xl border border-indigo-100 bg-indigo-50 p-3 text-xs leading-5 text-indigo-900"><Sparkles className="mt-0.5 h-4 w-4 shrink-0" />Provider credentials are held by the platform. Agents remain drafts until a calling provider is configured.</div>
      {error && <div role="alert" className="mt-4 flex gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700"><AlertCircle className="h-4 w-4 shrink-0" />{error}</div>}
      {formOpen && <form onSubmit={createAgent} className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><div className="grid gap-4 md:grid-cols-2"><Field label="Agent name" value={name} onChange={setName} required /><Field label="Voice" value={voice} onChange={setVoice} placeholder="Provider voice ID (optional)" /><Field label="Language" value={language} onChange={setLanguage} placeholder="English, Hindi, Hinglish..." /><Field label="Description" value={description} onChange={setDescription} /><TextArea label="Greeting" value={greeting} onChange={setGreeting} /><TextArea label="Closing message" value={closing} onChange={setClosing} /><TextArea label="Business context" value={context} onChange={setContext} /><TextArea label="System instructions" value={instructions} onChange={setInstructions} /></div><div className="mt-4 flex justify-end gap-2"><button type="button" onClick={() => setFormOpen(false)} className="rounded-lg px-3 py-2 text-sm text-slate-600 hover:bg-slate-50">Cancel</button><button disabled={loading} className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">{loading && <Loader2 className="h-4 w-4 animate-spin" />}Save draft</button></div></form>}
      {agents.length === 0 ? <div className="mt-6 rounded-2xl border border-slate-200 bg-white px-4 py-16 text-center"><Bot className="mx-auto h-9 w-9 text-slate-300" /><p className="mt-3 font-semibold">No agents configured</p><p className="mt-1 text-sm text-slate-500">Create a draft agent for your team’s calling workflows.</p></div> : <div className="mt-6 grid gap-4 lg:grid-cols-2">{agents.map((agent) => <article key={agent.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><div className="flex items-start justify-between gap-3"><div className="flex gap-3"><span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600"><Bot className="h-5 w-5" /></span><div><h2 className="font-semibold">{agent.name}</h2><p className="mt-0.5 text-xs text-slate-500">{agent.description || "No description"}</p></div></div><span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold capitalize text-slate-600">{agent.status}</span></div><div className="mt-4 grid grid-cols-2 gap-3 text-xs"><div className="rounded-lg bg-slate-50 p-3"><p className="text-slate-500">Language</p><p className="mt-1 font-semibold text-slate-800">{agent.language || "Not set"}</p></div><div className="rounded-lg bg-slate-50 p-3"><p className="text-slate-500">Voice</p><p className="mt-1 font-semibold text-slate-800">{agent.voice || "Provider default"}</p></div></div><p className="mt-4 line-clamp-3 text-sm leading-6 text-slate-600">{agent.system_instructions || "Add instructions to describe how this agent should handle a conversation."}</p><button onClick={() => archiveAgent(agent)} className="mt-4 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50">{agent.status === "archived" ? "Restore as draft" : "Archive agent"}</button></article>)}</div>}
    </section></main>;
}

function Field({ label, value, onChange, placeholder, required = false }: { label: string; value: string; onChange: (value: string) => void; placeholder?: string; required?: boolean }) { return <label className="block text-xs font-semibold text-slate-700">{label}<input required={required} value={value} placeholder={placeholder} onChange={(event) => onChange(event.target.value)} className="mt-1.5 block w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm font-normal outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500" /></label>; }
function TextArea({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) { return <label className="block text-xs font-semibold text-slate-700">{label}<textarea rows={3} value={value} onChange={(event) => onChange(event.target.value)} className="mt-1.5 block w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm font-normal outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500" /></label>; }
