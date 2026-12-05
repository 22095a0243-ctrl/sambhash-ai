"use client";

import Link from "next/link";
import { Activity, ArrowUpRight, AudioLines, ContactRound, PhoneCall, Wallet } from "lucide-react";
import { CartesianGrid, Cell, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

export type CallDay = { date: string; calls: number };
export type OutcomeSlice = { name: string; value: number };
const COLORS = ["#4f46e5", "#10b981", "#f59e0b", "#ef4444", "#64748b", "#8b5cf6"];
const inr = (value: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 }).format(value);

export default function DashboardCharts({ callsToday, connectRate, interestedLeads, credits, dailyData, outcomeData }: { callsToday: number; connectRate: number; interestedLeads: number; credits: number; dailyData: CallDay[]; outcomeData: OutcomeSlice[] }) {
  const stats = [
    { label: "Calls today", value: callsToday.toLocaleString("en-IN"), detail: "Call attempts started today", icon: PhoneCall, accent: "bg-indigo-50 text-indigo-600" },
    { label: "Connect rate", value: `${connectRate}%`, detail: "Last 14 days", icon: Activity, accent: "bg-emerald-50 text-emerald-600" },
    { label: "Interested leads", value: interestedLeads.toLocaleString("en-IN"), detail: "In your pipeline", icon: ContactRound, accent: "bg-amber-50 text-amber-600" },
    { label: "Credits left", value: inr(credits), detail: "Available workspace balance", icon: Wallet, accent: "bg-violet-50 text-violet-600" },
  ];
  return <>
    <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end"><div><p className="text-xs font-semibold uppercase tracking-[0.14em] text-indigo-600">Workspace overview</p><h1 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">Dashboard</h1><p className="mt-1 text-sm text-slate-500">Your calling activity and lead outcomes at a glance.</p></div><Link href="/workspace/campaigns" className="inline-flex h-9 w-fit items-center gap-2 rounded-lg bg-indigo-600 px-3.5 text-sm font-semibold text-white hover:bg-indigo-700">View campaigns <ArrowUpRight className="h-4 w-4" /></Link></div>
    <section aria-label="Workspace metrics" className="mt-7 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{stats.map((stat) => { const Icon = stat.icon; return <article key={stat.label} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><div className="flex items-center justify-between"><span className="text-sm font-medium text-slate-500">{stat.label}</span><span className={`grid h-9 w-9 place-items-center rounded-xl ${stat.accent}`}><Icon className="h-[18px] w-[18px]" /></span></div><p className="mt-4 text-2xl font-bold tabular-nums">{stat.value}</p><p className="mt-1 text-xs text-slate-400">{stat.detail}</p></article>; })}</section>
    <div className="mt-6 grid gap-5 xl:grid-cols-[1.55fr_1fr]">
      <ChartCard title="Calls over time" subtitle="Daily call attempts · last 14 days" icon={<AudioLines className="h-4 w-4 text-indigo-600" />}><ResponsiveContainer width="100%" height="100%"><LineChart data={dailyData} margin={{ top: 12, right: 8, left: -18, bottom: 0 }}><CartesianGrid stroke="#eef0f5" strokeDasharray="4 4" vertical={false} /><XAxis dataKey="date" tick={{ fontSize: 11, fill: "#94a3b8" }} axisLine={false} tickLine={false} /><YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "#94a3b8" }} axisLine={false} tickLine={false} /><Tooltip contentStyle={{ borderRadius: 12, borderColor: "#e2e8f0", fontSize: 12 }} /><Line type="monotone" dataKey="calls" name="Calls" stroke="#4f46e5" strokeWidth={3} dot={{ r: 3, fill: "#4f46e5", strokeWidth: 0 }} activeDot={{ r: 5 }} /></LineChart></ResponsiveContainer></ChartCard>
      <ChartCard title="Call outcomes" subtitle="Last 14 days" icon={<Activity className="h-4 w-4 text-indigo-600" />}><div className="flex h-full flex-col items-center justify-center sm:flex-row"><div className="h-[210px] w-full max-w-[230px]"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={outcomeData} dataKey="value" nameKey="name" innerRadius={57} outerRadius={83} paddingAngle={3} stroke="none">{outcomeData.map((entry, index) => <Cell key={entry.name} fill={COLORS[index % COLORS.length]} />)}</Pie><Tooltip contentStyle={{ borderRadius: 12, borderColor: "#e2e8f0", fontSize: 12 }} /></PieChart></ResponsiveContainer></div><div className="w-full space-y-2 px-2 sm:max-w-[180px]">{outcomeData.length ? outcomeData.map((entry, index) => <div key={entry.name} className="flex items-center justify-between gap-3 text-xs"><span className="flex min-w-0 items-center gap-2 text-slate-600"><span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: COLORS[index % COLORS.length] }} /><span className="truncate">{entry.name}</span></span><span className="font-semibold tabular-nums text-slate-900">{entry.value}</span></div>) : <p className="text-center text-xs text-slate-400">Outcomes appear after calls are recorded.</p>}</div></div></ChartCard>
    </div>
  </>;
}

function ChartCard({ title, subtitle, icon, children }: { title: string; subtitle: string; icon: React.ReactNode; children: React.ReactNode }) { return <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><div className="flex items-start justify-between"><div><h2 className="font-semibold">{title}</h2><p className="mt-1 text-xs text-slate-500">{subtitle}</p></div><span className="grid h-8 w-8 place-items-center rounded-lg bg-indigo-50">{icon}</span></div>{children ? <div className="mt-4 h-[265px] w-full">{children}</div> : null}</section>; }
