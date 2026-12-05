import { Activity, Building2, CreditCard, Users } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { requireAdminPage } from "@/lib/admin/server";

function startOfIstMonth(now: Date) {
  const ist = new Date(now.getTime() + 330 * 60 * 1000);
  return new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), 1) - 330 * 60 * 1000);
}

function startOfIstDay(now: Date) {
  const ist = new Date(now.getTime() + 330 * 60 * 1000);
  return new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate()) - 330 * 60 * 1000);
}

export default async function AdminDashboardPage() {
  await requireAdminPage(["ADMIN", "SUPERADMIN"]);
  const now = new Date();
  const [workspaces, users, callsToday, revenue, failedPayments] = await Promise.all([
    prisma.workspace.count(),
    prisma.user.count(),
    prisma.callAttempt.count({ where: { createdAt: { gte: startOfIstDay(now) } } }),
    prisma.paymentOrder.aggregate({ where: { status: "PAID", createdAt: { gte: startOfIstMonth(now) } }, _sum: { amountPaise: true } }),
    prisma.paymentOrder.count({ where: { status: "FAILED", createdAt: { gte: startOfIstMonth(now) } } }),
  ]);
  const metrics = [
    { label: "Workspaces", value: workspaces, Icon: Building2 },
    { label: "Users", value: users, Icon: Users },
    { label: "Calls today", value: callsToday, Icon: Activity },
    { label: "Revenue this month", value: new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format((revenue._sum.amountPaise ?? 0) / 100), Icon: CreditCard },
    { label: "Failed payments this month", value: failedPayments, Icon: CreditCard },
  ];
  return <><p className="text-xs font-bold uppercase tracking-[0.2em] text-indigo-300">Platform overview</p><h1 className="mt-2 text-3xl font-bold">Admin dashboard</h1><p className="mt-2 text-sm text-slate-400">Current operational totals. Revenue includes paid Razorpay orders only.</p>
    <div className="mt-7 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{metrics.map(({ label, value, Icon }) => <article key={label} className="rounded-2xl border border-slate-800 bg-slate-900 p-5"><div className="flex items-center justify-between text-sm text-slate-400"><span>{label}</span><Icon className="h-4 w-4 text-indigo-300" /></div><p className="mt-4 text-3xl font-bold text-white">{typeof value === "number" ? new Intl.NumberFormat("en-IN").format(value) : value}</p></article>)}</div>
    <div className="mt-6 rounded-2xl border border-slate-800 bg-slate-900 p-5"><h2 className="font-semibold">Staff-only console</h2><p className="mt-2 max-w-2xl text-sm leading-6 text-slate-400">Customer access and platform staff access use separate sessions. Admin API handlers re-check your current database role, account status, and MFA enrollment on every request.</p></div>
  </>;
}
