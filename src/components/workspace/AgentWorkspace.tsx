"use client";

import { useState, type FormEvent } from "react";
import { Bot, Languages, LoaderCircle, MessageSquareText, PhoneForwarded, Plus, Radio, Sparkles, Volume2, X } from "lucide-react";
import { Button } from "@/components/ui/button";

type AgentRow = {
  id: string; name: string; language: string; voiceId: string | null;
  firstMessage: string | null; transferRule: string | null;
  status: "DRAFT" | "ACTIVE" | "PAUSED" | "ARCHIVED";
  createdAt: string; updatedAt: string; campaignCount: number;
};

const languageOptions = [
  ["hi-IN", "Hindi"], ["en-IN", "English (India)"], ["ta-IN", "Tamil"], ["te-IN", "Telugu"],
  ["kn-IN", "Kannada"], ["ml-IN", "Malayalam"], ["mr-IN", "Marathi"],
];
const voiceOptions = [["meera-warm", "Meera · warm"], ["arjun-clear", "Arjun · clear"], ["sana-bright", "Sana · bright"], ["kabir-calm", "Kabir · calm"]];

export default function AgentWorkspace({ initialAgents }: { initialAgents: AgentRow[] }) {
  const [agents, setAgents] = useState(initialAgents);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [name, setName] = useState("");
  const [instruction, setInstruction] = useState("");
  const [language, setLanguage] = useState("hi-IN");
  const [voiceId, setVoiceId] = useState("meera-warm");
  const [openingLine, setOpeningLine] = useState("");
  const [transferRule, setTransferRule] = useState("");

  async function createAgent(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError("");
    try {
      const response = await fetch("/api/agents", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name, instruction, language, voiceId, openingLine, transferRule }) });
      const body = (await response.json()) as { agent?: Omit<AgentRow, "createdAt" | "updatedAt" | "campaignCount"> & { createdAt: string; updatedAt: string }; error?: string };
      if (!response.ok || !body.agent) throw new Error(body.error ?? "Could not create the AI employee.");
      setAgents((current) => [{ ...body.agent as AgentRow, campaignCount: 0 }, ...current]);
      setOpen(false); setName(""); setInstruction(""); setOpeningLine(""); setTransferRule("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not create the AI employee.");
    } finally { setBusy(false); }
  }

  async function toggleAgent(agent: AgentRow) {
    const nextStatus = agent.status === "ACTIVE" ? "PAUSED" : "ACTIVE";
    setError("");
    const response = await fetch(`/api/agents/${agent.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status: nextStatus }) });
    const body = (await response.json()) as { error?: string };
    if (!response.ok) { setError(body.error ?? "Could not update the employee."); return; }
    setAgents((current) => current.map((item) => item.id === agent.id ? { ...item, status: nextStatus } : item));
  }

  return <>
    <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end"><div><p className="text-xs font-semibold uppercase tracking-[0.14em] text-indigo-600">AI team</p><h1 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">AI Employees</h1><p className="mt-1 text-sm text-slate-500">Describe the job in plain language, then set the voice and handoff rules.</p></div><Button size="sm" onClick={() => setOpen(true)}><Plus className="h-4 w-4"/>Create employee</Button></div>
    {error && <p role="alert" className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>}
    {agents.length === 0 ? <section className="mt-6 rounded-2xl border border-dashed border-slate-300 bg-white px-5 py-16 text-center"><span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-indigo-50 text-indigo-700"><Bot className="h-6 w-6"/></span><h2 className="mt-4 text-sm font-semibold">Your first AI employee starts with a simple instruction</h2><p className="mx-auto mt-1 max-w-md text-xs leading-5 text-slate-500">For example: “Call new coaching enquiries, ask which exam they are preparing for, explain the next demo class, and offer to book a seat.”</p><Button className="mt-5" size="sm" onClick={() => { setInstruction("Call new coaching enquiries, ask which exam they are preparing for, explain the next demo class, and offer to book a seat."); setName("Coaching enquiry assistant"); setOpeningLine("Hello! I’m calling from the coaching team. Is this a good time to talk about your enquiry?"); setOpen(true); }}><Sparkles className="h-4 w-4"/>Start from an example</Button></section> : <section className="mt-6 grid gap-4 xl:grid-cols-2">{agents.map((agent) => <article key={agent.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><div className="flex items-start gap-3"><span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-indigo-50 text-indigo-700"><Bot className="h-5 w-5"/></span><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><h2 className="truncate text-sm font-semibold">{agent.name}</h2><span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${agent.status === "ACTIVE" ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600"}`}>{agent.status.toLowerCase()}</span></div><p className="mt-1 text-xs text-slate-500">{agent.campaignCount} campaign{agent.campaignCount === 1 ? "" : "s"}</p></div><Button variant="outline" size="sm" onClick={() => void toggleAgent(agent)}>{agent.status === "ACTIVE" ? "Pause" : "Activate"}</Button></div><div className="mt-5 grid gap-3 sm:grid-cols-2"><div className="rounded-xl bg-slate-50 p-3"><p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide text-slate-400"><Languages className="h-3.5 w-3.5"/>Language</p><p className="mt-1.5 text-xs font-medium text-slate-700">{languageOptions.find(([value]) => value === agent.language)?.[1] ?? agent.language}</p></div><div className="rounded-xl bg-slate-50 p-3"><p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide text-slate-400"><Volume2 className="h-3.5 w-3.5"/>Voice</p><p className="mt-1.5 text-xs font-medium text-slate-700">{voiceOptions.find(([value]) => value === agent.voiceId)?.[1] ?? agent.voiceId ?? "Not selected"}</p></div></div><div className="mt-4 space-y-3"><div><p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide text-slate-400"><MessageSquareText className="h-3.5 w-3.5"/>Opening line</p><p className="mt-1 text-xs leading-5 text-slate-700">{agent.firstMessage || "Not set"}</p></div><div><p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide text-slate-400"><PhoneForwarded className="h-3.5 w-3.5"/>Transfer rule</p><p className="mt-1 text-xs leading-5 text-slate-700">{agent.transferRule || "No transfer rule set"}</p></div></div></article>)}</section>}
    {open && <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4"><section role="dialog" aria-modal="true" aria-labelledby="agent-dialog-title" className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl sm:p-6"><div className="flex items-start justify-between"><div><p className="text-xs font-semibold uppercase tracking-wide text-indigo-600">New AI employee</p><h2 id="agent-dialog-title" className="mt-1 text-lg font-bold">Describe the job</h2><p className="mt-1 text-xs text-slate-500">Your instruction becomes the employee’s call guidance.</p></div><button aria-label="Close" disabled={busy} onClick={() => setOpen(false)} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"><X className="h-4 w-4"/></button></div><form onSubmit={createAgent} className="mt-5 space-y-4"><label className="block text-xs font-semibold text-slate-700">Employee name<input required minLength={2} maxLength={80} value={name} onChange={(event) => setName(event.target.value)} placeholder="Meera · New lead qualification" className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 px-3 text-sm font-normal"/></label><label className="block text-xs font-semibold text-slate-700">Plain-language instruction<textarea required minLength={10} maxLength={5000} rows={4} value={instruction} onChange={(event) => setInstruction(event.target.value)} placeholder="Call new real estate enquiries. Ask which area and budget they prefer, answer basic questions, and offer to book a site visit." className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm font-normal leading-5"/></label><div className="grid gap-3 sm:grid-cols-2"><label className="text-xs font-semibold text-slate-700">Language<select value={language} onChange={(event) => setLanguage(event.target.value)} className="mt-1.5 block h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm font-normal">{languageOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label><label className="text-xs font-semibold text-slate-700">Voice<select value={voiceId} onChange={(event) => setVoiceId(event.target.value)} className="mt-1.5 block h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm font-normal">{voiceOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label></div><label className="block text-xs font-semibold text-slate-700">Opening line<textarea required maxLength={500} rows={2} value={openingLine} onChange={(event) => setOpeningLine(event.target.value)} placeholder="Hello! I’m calling about your enquiry. Is now a good time?" className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm font-normal"/></label><label className="block text-xs font-semibold text-slate-700">Transfer to a person when…<textarea maxLength={1000} rows={2} value={transferRule} onChange={(event) => setTransferRule(event.target.value)} placeholder="The caller asks for a person, or needs help with a billing dispute." className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm font-normal"/></label>{error && <p role="alert" className="text-xs text-rose-700">{error}</p>}<div className="flex justify-end gap-2 pt-1"><Button type="button" variant="outline" disabled={busy} onClick={() => setOpen(false)}>Cancel</Button><Button type="submit" disabled={busy}>{busy ? <LoaderCircle className="h-4 w-4 animate-spin"/> : <Radio className="h-4 w-4"/>}Create employee</Button></div></form></section></div>}
  </>;
}
