import Link from "next/link";
import { redirect } from "next/navigation";
import { AlertCircle, ArrowLeft, Database } from "lucide-react";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import CrmWorkspace from "@/components/crm/CrmWorkspace";
import type { CrmLead, UserProfile } from "@/types/crm";

export const dynamic = "force-dynamic";

export default async function CrmPage() {
  if (!isSupabaseConfigured()) {
    return (
      <div className="min-h-screen bg-[#FAFAFC] flex items-center justify-center p-4">
        <div className="max-w-lg w-full bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 shadow-sm space-y-4">
          <div className="w-10 h-10 rounded-xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center">
            <Database className="w-5 h-5" />
          </div>
          <h1 className="text-xl font-bold text-slate-900">
            Connect Your Supabase Project
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            The CRM &amp; authentication backend is ready, and only needs your Supabase project credentials in{" "}
            <code className="font-mono text-xs bg-slate-100 px-1.5 py-0.5 rounded">
              .env.local
            </code>
            .
          </p>
          <ol className="list-decimal pl-5 text-xs sm:text-sm text-slate-600 space-y-1.5">
            <li>
              Copy <code className="font-mono">.env.local.example</code> to{" "}
              <code className="font-mono">.env.local</code> and add{" "}
              <code className="font-mono">NEXT_PUBLIC_SUPABASE_URL</code> and{" "}
              <code className="font-mono">NEXT_PUBLIC_SUPABASE_ANON_KEY</code>.
            </li>
            <li>
              Run <code className="font-mono">supabase/schema.sql</code> in your Supabase SQL Editor to create{" "}
              <code className="font-mono">profiles</code>,{" "}
              <code className="font-mono">crm_leads</code>, and{" "}
              <code className="font-mono">crm_activities</code>.
            </li>
            <li>Restart the Next.js dev server and sign up at /signup.</li>
          </ol>
          <div className="pt-2 flex items-center gap-3">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 hover:text-indigo-700"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Homepage</span>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const supabase = await createServerSupabaseClient();
  if (!supabase) {
    redirect("/login");
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { data: membership } = await supabase
    .from("organization_members")
    .select("organization_id")
    .eq("user_id", user.id)
    .eq("status", "active")
    .limit(1)
    .maybeSingle();

  if (!membership) redirect("/dashboard");

  const { data: profileData } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .maybeSingle();

  const profile: UserProfile = {
    id: user.id,
    full_name:
      profileData?.full_name ??
      (user.user_metadata?.full_name as string | undefined) ??
      null,
    company_name:
      profileData?.company_name ??
      (user.user_metadata?.company_name as string | undefined) ??
      null,
    phone:
      profileData?.phone ??
      (user.user_metadata?.phone as string | undefined) ??
      null,
    email: profileData?.email ?? user.email ?? null,
  };

  const { data: leadsData, error: leadsError } = await supabase
    .from("crm_leads")
    .select("*")
    .eq("organization_id", membership.organization_id)
    .order("created_at", { ascending: false });

  if (leadsError) {
    return (
      <div className="min-h-screen bg-[#FAFAFC] flex items-center justify-center p-4">
        <div className="max-w-lg w-full bg-white rounded-2xl border border-rose-200 p-6 shadow-sm space-y-3">
          <div className="flex items-center gap-2 text-rose-600 font-bold text-sm">
            <AlertCircle className="w-5 h-5" />
            <span>Supabase CRM Schema Not Initialized</span>
          </div>
          <p className="text-xs sm:text-sm text-slate-600">
            {leadsError.message}. Run{" "}
            <code className="font-mono bg-slate-100 px-1 py-0.5 rounded">
              supabase/schema.sql
            </code>{" "}
            in your Supabase Dashboard SQL Editor, then refresh this page.
          </p>
        </div>
      </div>
    );
  }

  return (
    <CrmWorkspace
      userId={user.id}
      organizationId={membership.organization_id}
      profile={profile}
      initialLeads={(leadsData as CrmLead[]) ?? []}
    />
  );
}
