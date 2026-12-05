import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, FileAudio, PhoneCall } from "lucide-react";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export const dynamic = "force-dynamic";

export default async function CallDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isSupabaseConfigured()) redirect("/login");
  const supabase = await createServerSupabaseClient();
  if (!supabase) redirect("/login");
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: membership } = await supabase.from("organization_members").select("organization_id").eq("user_id", user.id).eq("status", "active").limit(1).maybeSingle();
  if (!membership) redirect("/dashboard");
  const { data: call } = await supabase.from("calls").select("*, contacts(name, phone), campaigns(name), ai_agents(name)").eq("id", id).eq("organization_id", membership.organization_id).maybeSingle();
  if (!call) notFound();
  const [{ data: transcript }, { data: recording }] = await Promise.all([
    supabase.from("call_transcripts").select("transcript, summary, customer_intent, follow_up_recommendations").eq("call_id", call.id).eq("organization_id", membership.organization_id).maybeSingle(),
    supabase.from("call_recordings").select("storage_bucket, storage_path, retention_until").eq("call_id", call.id).eq("organization_id", membership.organization_id).maybeSingle(),
  ]);
  let recordingUrl: string | null = null;
  if (recording) {
    const { data: signed } = await supabase.storage.from(recording.storage_bucket).createSignedUrl(recording.storage_path, 300);
    recordingUrl = signed?.signedUrl ?? null;
  }
  const summary = transcript?.summary;
  const recommendations = transcript?.follow_up_recommendations;
  return <main className="min-h-screen bg-[#FAFAFC] text-slate-900"><header className="border-b border-slate-200 bg-white"><div className="mx-auto max-w-5xl px-4 py-4 sm:px-6"><Link href="/calls" className="inline-flex items-center gap-2 text-sm font-semibold text-slate-700"><ArrowLeft className="h-4 w-4" /> Call history</Link></div></header><section className="mx-auto max-w-5xl px-4 py-8 sm:px-6"><p className="text-sm font-semibold text-indigo-600">Call record</p><h1 className="mt-1 text-3xl font-bold tracking-tight">{call.contacts?.name || "Call details"}</h1><p className="mt-1 font-mono text-sm text-slate-500">{call.contacts?.phone || "Phone unavailable"}</p><div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{[["Status", call.status], ["Campaign", call.campaigns?.name || "Individual call"], ["AI agent", call.ai_agents?.name || "—"], ["Outcome", call.outcome || "—"], ["Duration", `${call.duration_seconds}s`], ["Credits used", call.credits_consumed]].map(([label, value]) => <article key={label} className="rounded-xl border border-slate-200 bg-white p-4"><p className="text-xs font-medium text-slate-500">{label}</p><p className="mt-1 font-semibold capitalize">{String(value)}</p></article>)}</div>
    <div className="mt-6 grid gap-4 lg:grid-cols-2"><article className="rounded-2xl border border-slate-200 bg-white p-5"><div className="flex items-center gap-2 font-semibold"><FileAudio className="h-4 w-4 text-indigo-600" />Recording</div>{recordingUrl ? <audio className="mt-4 w-full" controls src={recordingUrl}>Audio playback is not supported.</audio> : <p className="mt-3 text-sm text-slate-500">No authorized recording is available for this call.</p>}{recording?.retention_until && <p className="mt-2 text-xs text-slate-400">Retention until {new Date(recording.retention_until).toLocaleString()}</p>}</article><article className="rounded-2xl border border-slate-200 bg-white p-5"><h2 className="font-semibold">Call summary</h2><p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-slate-600">{summary || "No summary recorded."}</p>{transcript?.customer_intent && <p className="mt-4 text-sm"><span className="font-semibold">Customer intent: </span>{transcript.customer_intent}</p>}{recommendations && <div className="mt-4"><p className="text-sm font-semibold">Follow-up recommendations</p><pre className="mt-2 whitespace-pre-wrap text-xs leading-5 text-slate-600">{JSON.stringify(recommendations, null, 2)}</pre></div>}</article></div><article className="mt-4 rounded-2xl border border-slate-200 bg-white p-5"><div className="flex items-center gap-2 font-semibold"><PhoneCall className="h-4 w-4 text-indigo-600" />Transcript</div><pre className="mt-3 max-h-[500px] overflow-auto whitespace-pre-wrap rounded-lg bg-slate-50 p-4 text-xs leading-5 text-slate-700">{transcript?.transcript ? JSON.stringify(transcript.transcript, null, 2) : "No transcript recorded."}</pre></article></section></main>;
}
