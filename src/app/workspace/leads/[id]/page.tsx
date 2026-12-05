import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, Building2, CalendarDays, Mail, Phone, UserRound } from "lucide-react";
import { getWorkspaceContext } from "@/lib/auth-workspace";
import { LEAD_STATUS_LABELS } from "@/lib/leads";
import { prisma } from "@/lib/prisma";
import LeadTimeline from "@/components/workspace/LeadTimeline";
import LeadConsentControl from "@/components/workspace/LeadConsentControl";

function formatDate(value: Date, withTime = false) {
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Asia/Kolkata",
    ...(withTime ? { hour: "2-digit", minute: "2-digit" } : {}),
  }).format(value);
}

export default async function LeadDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const context = await getWorkspaceContext();
  if (!context) redirect("/auth/signin");
  const { id } = await params;
  const lead = await prisma.lead.findFirst({
    where: { id, workspaceId: context.workspaceId },
    include: { activities: { where: { workspaceId: context.workspaceId }, orderBy: { createdAt: "desc" }, take: 100 } },
  });
  if (!lead) notFound();

  return <>
    <Link href="/workspace/leads" className="inline-flex items-center gap-2 text-xs font-semibold text-slate-500 hover:text-slate-900"><ArrowLeft className="h-4 w-4"/>Back to leads</Link>
    <div className="mt-4 flex flex-col justify-between gap-4 sm:flex-row sm:items-start"><div className="flex items-center gap-3"><span className="grid h-12 w-12 place-items-center rounded-full bg-indigo-50 text-lg font-bold text-indigo-700">{lead.name.slice(0, 1).toUpperCase()}</span><div><p className="text-xs font-semibold uppercase tracking-[0.14em] text-indigo-600">Lead profile</p><h1 className="mt-1 text-2xl font-bold tracking-tight">{lead.name}</h1><p className="mt-1 text-xs text-slate-500">Added {formatDate(lead.createdAt)}</p></div></div><span className="inline-flex w-fit rounded-full bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-700">{LEAD_STATUS_LABELS[lead.status]}</span></div>
    <div className="mt-6 grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(360px,0.8fr)]">
      <section className="space-y-5">
        <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><div className="flex items-center gap-2"><UserRound className="h-4 w-4 text-indigo-600"/><h2 className="text-sm font-semibold">Profile</h2></div><div className="mt-5 grid gap-x-8 gap-y-5 sm:grid-cols-2">{[[Phone, "Phone", lead.phone], [Mail, "Email", lead.email || "Not provided"], [Building2, "Company", lead.company || "Not provided"], [CalendarDays, "Added", formatDate(lead.createdAt, true)]].map(([Icon, label, value]) => <div key={String(label)} className="flex min-w-0 items-start gap-2.5"><Icon className="mt-0.5 h-4 w-4 shrink-0 text-slate-400"/><div className="min-w-0"><p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">{String(label)}</p><p className="mt-1 break-words text-sm font-medium text-slate-800">{String(value)}</p></div></div>)}</div><div className="mt-5 grid gap-4 border-t border-slate-100 pt-4 sm:grid-cols-2"><div><p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Source</p><p className="mt-1 text-sm font-medium">{lead.source || "—"}</p></div><div><p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Do not call</p><p className="mt-1 text-sm font-medium">{lead.doNotCall ? "Yes" : "No"}</p></div></div><LeadConsentControl leadId={lead.id} initialStatus={lead.consentStatus} initialWhatsappOptIn={lead.whatsappOptIn} /></article>
        <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><div className="flex items-center justify-between"><h2 className="text-sm font-semibold">Notes</h2><span className="text-[10px] text-slate-400">Private to this workspace</span></div><p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-slate-600">{lead.notes || "No profile notes yet."}</p></article>
      </section>
      <LeadTimeline leadId={lead.id} initialActivities={lead.activities.map((activity) => ({ id: activity.id, type: activity.type, summary: activity.summary, createdAt: activity.createdAt.toISOString() }))} />
    </div>
  </>;
}
