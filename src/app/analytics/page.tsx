import { redirect } from "next/navigation";
import { AlertCircle } from "lucide-react";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import AnalyticsCharts, { type AnalyticsDay, type CallStatusSlice } from "@/components/analytics/AnalyticsCharts";

export const dynamic = "force-dynamic";
type CallMetric = { status: string; duration_seconds: number; credits_consumed: number | string; created_at: string };
type CampaignOption = { id: string; name: string };
type Search = { start?: string; end?: string; campaign?: string };

function validDate(value: string | undefined): boolean { return Boolean(value && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`))); }

export default async function AnalyticsPage({ searchParams }: { searchParams: Promise<Search> }) {
  const query = await searchParams;
  if (!isSupabaseConfigured()) redirect("/login");
  const supabase = await createServerSupabaseClient();
  if (!supabase) redirect("/login");
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: membership } = await supabase.from("organization_members").select("organization_id").eq("user_id", user.id).eq("status", "active").limit(1).maybeSingle();
  if (!membership) redirect("/dashboard");
  // The default range is request-time data in this dynamic Server Component.
  // eslint-disable-next-line react-hooks/purity
  const today = new Date().toISOString().slice(0, 10);
  // eslint-disable-next-line react-hooks/purity
  const thirtyDaysAgo = new Date(Date.now() - 29 * 86400000).toISOString().slice(0, 10);
  const requestedStart = validDate(query.start) ? query.start! : thirtyDaysAgo;
  const requestedEnd = validDate(query.end) ? query.end! : today;
  const requestedRange = new Date(`${requestedEnd}T00:00:00.000Z`).getTime() - new Date(`${requestedStart}T00:00:00.000Z`).getTime();
  const validRange = requestedRange >= 0 && requestedRange <= 366 * 86400000;
  const start = validRange ? requestedStart : thirtyDaysAgo;
  const end = validRange ? requestedEnd : today;
  const startTime = new Date(`${start}T00:00:00.000Z`).toISOString();
  const endTime = new Date(new Date(`${end}T00:00:00.000Z`).getTime() + 86400000).toISOString();
  let callsQuery = supabase.from("calls").select("status, duration_seconds, credits_consumed, created_at", { count: "exact" }).eq("organization_id", membership.organization_id).gte("created_at", startTime).lt("created_at", endTime).order("created_at", { ascending: true }).range(0, 9999);
  if (query.campaign) callsQuery = callsQuery.eq("campaign_id", query.campaign);
  const [callsResult, campaignsResult] = await Promise.all([
    callsQuery,
    supabase.from("campaigns").select("id, name").eq("organization_id", membership.organization_id).order("created_at", { ascending: false }).limit(250),
  ]);
  if (callsResult.error || campaignsResult.error) return <main className="min-h-screen bg-[#FAFAFC] p-6"><div className="mx-auto mt-20 flex max-w-xl gap-3 rounded-xl border border-amber-200 bg-white p-5 text-sm text-amber-900"><AlertCircle className="h-5 w-5 shrink-0" />Analytics are available after the calling schema is applied.</div></main>;
  const days = new Map<string, AnalyticsDay>();
  const cursor = new Date(`${start}T00:00:00.000Z`);
  const last = new Date(`${end}T00:00:00.000Z`);
  while (cursor <= last) {
    const key = cursor.toISOString().slice(0, 10);
    days.set(key, { date: key.slice(5), calls: 0, answered: 0, completed: 0, failed: 0, minutes: 0, credits: 0 });
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  const statusCounts = new Map<string, number>();
  let totalSeconds = 0; let totalCredits = 0;
  for (const call of (callsResult.data as CallMetric[]) ?? []) {
    const key = call.created_at.slice(0, 10);
    const bucket = days.get(key);
    if (!bucket) continue;
    bucket.calls++;
    if (call.status === "answered" || call.status === "completed") bucket.answered++;
    if (call.status === "completed") bucket.completed++;
    if (call.status === "failed") bucket.failed++;
    bucket.minutes += call.duration_seconds / 60;
    bucket.credits += Number(call.credits_consumed || 0);
    totalSeconds += call.duration_seconds;
    totalCredits += Number(call.credits_consumed || 0);
    statusCounts.set(call.status, (statusCounts.get(call.status) ?? 0) + 1);
  }
  const statusSlices: CallStatusSlice[] = Array.from(statusCounts, ([status, value]) => ({ status, value }));
  return <AnalyticsCharts start={start} end={end} campaignId={query.campaign || ""} campaigns={(campaignsResult.data as CampaignOption[]) ?? []} dailyData={Array.from(days.values())} statusData={statusSlices} totalCalls={(callsResult.data ?? []).length} truncated={(callsResult.count ?? 0) > (callsResult.data?.length ?? 0)} totalMinutes={totalSeconds / 60} totalCredits={totalCredits} />;
}
