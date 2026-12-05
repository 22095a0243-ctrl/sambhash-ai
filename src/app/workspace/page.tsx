import { redirect } from "next/navigation";
import { getWorkspaceContext } from "@/lib/auth-workspace";
import { prisma } from "@/lib/prisma";
import DashboardCharts, { type CallDay, type OutcomeSlice } from "@/components/workspace/DashboardCharts";

export const dynamic = "force-dynamic";

function dayKey(date: Date) { return date.toISOString().slice(0, 10); }

export default async function WorkspaceHomePage() {
  const context = await getWorkspaceContext();
  if (!context) redirect("/auth/signin");
  const now = new Date();
  const todayStart = new Date(now); todayStart.setUTCHours(0, 0, 0, 0);
  const chartStart = new Date(todayStart); chartStart.setUTCDate(chartStart.getUTCDate() - 13);
  const [workspace, callsToday, calls30d, interestedLeads] = await Promise.all([
    prisma.workspace.findFirst({ where: { id: context.workspaceId }, select: { creditBalance: true } }),
    prisma.callAttempt.findMany({ where: { workspaceId: context.workspaceId, createdAt: { gte: todayStart } }, select: { status: true, outcome: true } }),
    prisma.callAttempt.findMany({ where: { workspaceId: context.workspaceId, createdAt: { gte: chartStart } }, orderBy: { createdAt: "asc" }, select: { createdAt: true, status: true, outcome: true } }),
    prisma.lead.count({ where: { workspaceId: context.workspaceId, status: "INTERESTED" } }),
  ]);
  const days = new Map<string, CallDay>();
  for (let offset = 0; offset < 14; offset++) {
    const date = new Date(chartStart); date.setUTCDate(date.getUTCDate() + offset);
    const key = dayKey(date);
    days.set(key, { date: key.slice(5), calls: 0 });
  }
  const outcomes = new Map<string, number>();
  for (const call of calls30d) {
    const day = days.get(dayKey(call.createdAt));
    if (day) day.calls++;
    const outcome = call.outcome || (call.status === "NO_ANSWER" ? "No answer" : call.status === "FAILED" ? "Failed" : "Other");
    outcomes.set(outcome, (outcomes.get(outcome) ?? 0) + 1);
  }
  const connected = calls30d.filter((call) => call.outcome && call.outcome !== "No answer" && call.outcome !== "Failed").length;
  const connectRate = calls30d.length ? Math.round((connected / calls30d.length) * 100) : 0;
  const outcomeData: OutcomeSlice[] = Array.from(outcomes, ([name, value]) => ({ name, value }));
  const credits = Number(workspace?.creditBalance ?? 0);

  return <DashboardCharts callsToday={callsToday.length} connectRate={connectRate} interestedLeads={interestedLeads} credits={credits} dailyData={Array.from(days.values())} outcomeData={outcomeData} />;
}
