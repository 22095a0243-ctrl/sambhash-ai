import Link from "next/link";
import { redirect } from "next/navigation";
import { AlertCircle, ArrowUpRight, Building2, ContactRound, PhoneCall, Wallet } from "lucide-react";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import SignOutButton from "@/components/dashboard/SignOutButton";

export const dynamic = "force-dynamic";

function MetricCard({ label, value, icon: Icon, hint }: { label: string; value: string; icon: typeof ContactRound; hint?: string }) {
  return <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><div className="flex items-center justify-between text-sm font-medium text-slate-500"><span>{label}</span><Icon className="h-4 w-4 text-indigo-600" /></div><p className="mt-3 text-3xl font-bold tracking-tight text-slate-900">{value}</p>{hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}</article>;
}

export default async function DashboardPage() {
  if (!isSupabaseConfigured()) redirect("/login");
  const supabase = await createServerSupabaseClient();
  if (!supabase) redirect("/login");
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: membership, error: membershipError } = await supabase
    .from("organization_members")
    .select("organization_id, role")
    .eq("user_id", user.id)
    .eq("status", "active")
    .limit(1)
    .maybeSingle();

  const { data: profile } = await supabase.from("profiles").select("full_name").eq("id", user.id).maybeSingle();
  const displayName = profile?.full_name || user.email || "Your workspace";

  if (membershipError || !membership) {
    return <SetupState title="Workspace setup is incomplete" detail="Your account is signed in, but no organization membership is available. Apply the SambhashAI foundation migration, then sign in again." />;
  }

  const { data: organization } = await supabase.from("organizations").select("name, status").eq("id", membership.organization_id).maybeSingle();
  const stats = await Promise.all([
    (async () => await supabase.from("crm_leads").select("id", { count: "exact", head: true }).eq("organization_id", membership.organization_id))(),
    (async () => await supabase.from("contacts").select("id", { count: "exact", head: true }).eq("organization_id", membership.organization_id))(),
    (async () => await supabase.from("campaigns").select("id", { count: "exact", head: true }).eq("organization_id", membership.organization_id))(),
    (async () => await supabase.from("calls").select("id", { count: "exact", head: true }).eq("organization_id", membership.organization_id))(),
    supabase.from("credit_accounts").select("balance").eq("organization_id", membership.organization_id).maybeSingle(),
  ]);
  const [leadsResult, contactsResult, campaignsResult, callsResult, walletResult] = stats;
  const schemaReady = ![contactsResult, campaignsResult, callsResult].some((result) => result.error);
  const availableCredits = walletResult.data?.balance;
  const money = typeof availableCredits === "number"
    ? new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 }).format(availableCredits)
    : availableCredits !== undefined && availableCredits !== null ? `₹${availableCredits}` : "—";

  return (
    <main className="min-h-screen bg-[#FAFAFC] text-slate-900">
      <header className="border-b border-slate-200 bg-white"><div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-4 sm:px-6 lg:px-8"><Link href="/" className="flex items-center gap-2 font-bold"><span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-white"><PhoneCall className="h-4 w-4" /></span>Sambhash AI</Link><div className="flex items-center gap-3"><span className="hidden text-right sm:block"><span className="block max-w-52 truncate text-sm font-semibold">{displayName}</span><span className="block text-xs text-slate-500">{organization?.name || "Organization"}</span></span><SignOutButton /></div></div></header>
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-8 sm:px-6 lg:grid-cols-[220px_1fr] lg:px-8">
        <aside><p className="mb-3 px-3 text-[11px] font-bold uppercase tracking-widest text-slate-400">Workspace</p><nav className="space-y-1"><Link href="/dashboard" className="block rounded-lg bg-indigo-50 px-3 py-2.5 text-sm font-semibold text-indigo-700">Overview</Link><Link href="/crm" className="block rounded-lg px-3 py-2.5 text-sm font-medium text-slate-600 hover:bg-white">Leads</Link><Link href="/contacts" className="block rounded-lg px-3 py-2.5 text-sm font-medium text-slate-600 hover:bg-white">Contacts</Link><Link href="/contacts/import" className="block rounded-lg px-3 py-2.5 text-sm font-medium text-slate-600 hover:bg-white">Import contacts</Link><Link href="/agents" className="block rounded-lg px-3 py-2.5 text-sm font-medium text-slate-600 hover:bg-white">AI agents</Link><Link href="/campaigns" className="block rounded-lg px-3 py-2.5 text-sm font-medium text-slate-600 hover:bg-white">Campaigns</Link><Link href="/calls" className="block rounded-lg px-3 py-2.5 text-sm font-medium text-slate-600 hover:bg-white">Call history</Link><Link href="/analytics" className="block rounded-lg px-3 py-2.5 text-sm font-medium text-slate-600 hover:bg-white">Analytics</Link><Link href="/credits" className="block rounded-lg px-3 py-2.5 text-sm font-medium text-slate-600 hover:bg-white">Credits</Link></nav><div className="mt-6 rounded-xl border border-slate-200 bg-white p-3"><p className="text-xs text-slate-500">Current role</p><p className="mt-1 text-sm font-semibold text-slate-800">{membership.role.replaceAll("_", " ")}</p></div></aside>
        <section className="min-w-0">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end"><div><p className="text-sm font-medium text-indigo-600">Workspace overview</p><h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">Welcome, {displayName.split(" ")[0]}</h1><p className="mt-1 text-sm text-slate-500">A live summary of your organization’s SambhashAI activity.</p></div><span className={`inline-flex w-fit rounded-full px-2.5 py-1 text-xs font-semibold ${organization?.status === "active" ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"}`}>{organization?.status || "Status unavailable"}</span></div>
          {!schemaReady && <div className="mt-6 flex gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /><p>Some workspace modules are not available yet. Apply the approved foundation migration to enable contacts, campaigns, calls, and credits.</p></div>}
          <div className="mt-7 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <MetricCard label="Leads" value={leadsResult.error ? "—" : String(leadsResult.count ?? 0)} icon={ContactRound} hint="CRM records in your workspace" />
            <MetricCard label="Contacts" value={contactsResult.error ? "—" : String(contactsResult.count ?? 0)} icon={Building2} hint="Organization contacts" />
            <MetricCard label="Campaigns" value={campaignsResult.error ? "—" : String(campaignsResult.count ?? 0)} icon={PhoneCall} hint="Calling campaigns" />
            <MetricCard label="Available credits" value={money} icon={Wallet} hint="Current organization wallet" />
          </div>
          <div className="mt-7 grid gap-4 lg:grid-cols-2">
            <article className="rounded-2xl border border-slate-200 bg-white p-5"><div className="flex items-start justify-between"><div><h2 className="font-semibold">CRM workspace</h2><p className="mt-1 text-sm text-slate-500">Manage leads and review recent activity.</p></div><ContactRound className="h-5 w-5 text-indigo-600" /></div><Link href="/crm" className="mt-5 inline-flex items-center gap-1 text-sm font-semibold text-indigo-600 hover:text-indigo-700">Open CRM <ArrowUpRight className="h-4 w-4" /></Link></article>
            <article className="rounded-2xl border border-slate-200 bg-white p-5"><div className="flex items-start justify-between"><div><h2 className="font-semibold">Calling activity</h2><p className="mt-1 text-sm text-slate-500">{callsResult.error ? "Call records are not available until the migration is applied." : `${callsResult.count ?? 0} calls recorded for this organization.`}</p></div><PhoneCall className="h-5 w-5 text-indigo-600" /></div><p className="mt-5 text-xs text-slate-400">Calling is enabled only after a provider is configured; no calls are simulated.</p></article>
          </div>
        </section>
      </div>
    </main>
  );
}

function SetupState({ title, detail }: { title: string; detail: string }) {
  return <main className="min-h-screen bg-[#FAFAFC] p-6"><div className="mx-auto mt-24 max-w-xl rounded-2xl border border-amber-200 bg-white p-6 shadow-sm"><div className="flex items-center gap-2 font-semibold text-amber-800"><AlertCircle className="h-5 w-5" />{title}</div><p className="mt-3 text-sm leading-6 text-slate-600">{detail}</p><Link className="mt-5 inline-flex text-sm font-semibold text-indigo-600" href="/">Back to SambhashAI</Link></div></main>;
}
