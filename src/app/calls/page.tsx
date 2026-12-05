import Link from "next/link";
import { redirect } from "next/navigation";
import { AlertCircle, ArrowLeft, PhoneCall } from "lucide-react";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export const dynamic = "force-dynamic";
type CallRow = { id: string; status: string; outcome: string | null; duration_seconds: number; credits_consumed: number | string; created_at: string; started_at: string | null; contacts: { name: string; phone: string } | null; campaigns: { name: string } | null; ai_agents: { name: string } | null };

export default async function CallsPage() {
  if (!isSupabaseConfigured()) redirect("/login");
  const supabase = await createServerSupabaseClient();
  if (!supabase) redirect("/login");
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: membership } = await supabase.from("organization_members").select("organization_id").eq("user_id", user.id).eq("status", "active").limit(1).maybeSingle();
  if (!membership) redirect("/dashboard");
  const { data, error } = await supabase.from("calls").select("id, status, outcome, duration_seconds, credits_consumed, created_at, started_at, contacts(name, phone), campaigns(name), ai_agents(name)").eq("organization_id", membership.organization_id).order("created_at", { ascending: false }).limit(200);
  if (error) return <main className="min-h-screen bg-[#FAFAFC] p-6"><div className="mx-auto mt-20 flex max-w-xl gap-3 rounded-xl border border-amber-200 bg-white p-5 text-sm text-amber-900"><AlertCircle className="h-5 w-5 shrink-0" />Call history will appear after the calling schema is applied and provider webhooks have recorded calls.</div></main>;
  const calls = (data as unknown as CallRow[]) ?? [];
  const money = (value: number | string) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 4 }).format(Number(value));
  const duration = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
  return <main className="min-h-screen bg-[#FAFAFC] text-slate-900"><header className="border-b border-slate-200 bg-white"><div className="mx-auto max-w-7xl px-4 py-4 sm:px-6 lg:px-8"><Link href="/dashboard" className="inline-flex items-center gap-2 text-sm font-semibold text-slate-700"><ArrowLeft className="h-4 w-4" /> Workspace</Link></div></header><section className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8"><p className="text-sm font-semibold text-indigo-600">Calling</p><h1 className="mt-1 text-3xl font-bold tracking-tight">Call history</h1><p className="mt-2 text-sm text-slate-500">Provider-recorded calls for this organization.</p><div className="mt-6 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">{calls.length === 0 ? <div className="px-4 py-16 text-center"><PhoneCall className="mx-auto h-8 w-8 text-slate-300" /><p className="mt-3 font-semibold">No calls recorded</p><p className="mt-1 text-sm text-slate-500">Calls will appear after a configured provider sends verified call events.</p></div> : <div className="overflow-x-auto"><table className="w-full min-w-[850px] text-left text-sm"><thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500"><tr><th className="px-4 py-3">Contact</th><th className="px-4 py-3">Campaign</th><th className="px-4 py-3">Date</th><th className="px-4 py-3">Duration</th><th className="px-4 py-3">Status / outcome</th><th className="px-4 py-3">Credits</th></tr></thead><tbody className="divide-y divide-slate-100">{calls.map((call) => <tr key={call.id} className="hover:bg-slate-50"><td className="px-4 py-3"><Link href={`/calls/${call.id}`} className="font-semibold text-indigo-700 hover:underline">{call.contacts?.name || "Deleted contact"}</Link><p className="font-mono text-xs text-slate-500">{call.contacts?.phone || "—"}</p></td><td className="px-4 py-3 text-slate-600">{call.campaigns?.name || "Individual call"}</td><td className="px-4 py-3 text-xs text-slate-500">{new Date(call.created_at).toLocaleString()}</td><td className="px-4 py-3 font-mono text-xs">{duration(call.duration_seconds)}</td><td className="px-4 py-3"><span className="rounded-full bg-slate-100 px-2 py-1 text-[11px] font-semibold capitalize text-slate-600">{call.status}</span><p className="mt-1 text-xs text-slate-500">{call.outcome || "—"}</p></td><td className="px-4 py-3 text-xs font-medium">{money(call.credits_consumed)}</td></tr>)}</tbody></table></div>}</div></section></main>;
}
