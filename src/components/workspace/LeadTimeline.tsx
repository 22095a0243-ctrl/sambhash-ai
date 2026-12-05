"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Activity, LoaderCircle, MessageSquareText, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";

type ActivityItem = { id: string; type: string; summary: string; createdAt: string };

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" }).format(new Date(value));
}

export default function LeadTimeline({ leadId, initialActivities }: { leadId: string; initialActivities: ActivityItem[] }) {
  const router = useRouter();
  const [activities, setActivities] = useState(initialActivities);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function addNote(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true); setError("");
    try {
      const response = await fetch(`/api/leads/${leadId}/notes`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ note }) });
      const body = (await response.json()) as { activity?: ActivityItem; error?: string };
      if (!response.ok || !body.activity) throw new Error(body.error ?? "Could not save the note.");
      setActivities((current) => [body.activity as ActivityItem, ...current]);
      setNote("");
      router.refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not save the note.");
    } finally {
      setBusy(false);
    }
  }

  return <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><div className="flex items-center gap-2"><Activity className="h-4 w-4 text-indigo-600"/><h2 className="text-sm font-semibold">Timeline</h2><span className="ml-auto text-[10px] text-slate-400">Latest 100 events</span></div><form onSubmit={addNote} className="mt-4"><label htmlFor="lead-note" className="text-xs font-semibold text-slate-700">Add a note</label><textarea id="lead-note" value={note} onChange={(event) => setNote(event.target.value)} rows={3} maxLength={5000} placeholder="Record a follow-up, conversation detail, or next step…" className="mt-1.5 block w-full resize-y rounded-lg border border-slate-200 px-3 py-2.5 text-sm outline-none placeholder:text-slate-400 focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100"/>{error && <p role="alert" className="mt-2 text-xs text-rose-700">{error}</p>}<div className="mt-2 flex justify-end"><Button type="submit" size="sm" disabled={busy || !note.trim()}>{busy ? <LoaderCircle className="h-3.5 w-3.5 animate-spin"/> : <Plus className="h-3.5 w-3.5"/>}Add note</Button></div></form><div className="mt-5 border-t border-slate-100 pt-5">{activities.length === 0 ? <div className="py-5 text-center"><MessageSquareText className="mx-auto h-6 w-6 text-slate-300"/><p className="mt-2 text-xs text-slate-500">Activity and notes will appear here.</p></div> : <ol className="space-y-5">{activities.map((activity, index) => <li key={activity.id} className="relative flex gap-3"><span className="relative mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full bg-slate-100 text-slate-500"><span className="text-[10px] font-bold">{activity.type === "NOTE_ADDED" ? "N" : activity.type === "STATUS_CHANGED" ? "S" : activity.type === "IMPORTED" ? "I" : "L"}</span>{index < activities.length - 1 && <span className="absolute left-1/2 top-7 h-[calc(100%+1.25rem)] w-px -translate-x-1/2 bg-slate-200"/>}</span><div className="min-w-0 flex-1"><p className="whitespace-pre-wrap break-words text-xs leading-5 text-slate-700">{activity.summary}</p><p className="mt-1 text-[10px] text-slate-400">{formatDate(activity.createdAt)}</p></div></li>)}</ol>}</div></section>;
}
