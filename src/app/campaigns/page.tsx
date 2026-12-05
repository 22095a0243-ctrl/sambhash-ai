import { redirect } from "next/navigation";
import { AlertCircle } from "lucide-react";
import CampaignWorkspace, { type CampaignContact, type CampaignRecord, type CampaignAgent } from "@/components/campaigns/CampaignWorkspace";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export const dynamic = "force-dynamic";

export default async function CampaignsPage() {
  if (!isSupabaseConfigured()) redirect("/login");
  const supabase = await createServerSupabaseClient();
  if (!supabase) redirect("/login");
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: membership } = await supabase.from("organization_members").select("organization_id").eq("user_id", user.id).eq("status", "active").limit(1).maybeSingle();
  if (!membership) redirect("/dashboard");
  const [campaignResult, contactsResult, agentsResult, targetsResult] = await Promise.all([
    supabase.from("campaigns").select("*").eq("organization_id", membership.organization_id).order("created_at", { ascending: false }),
    supabase.from("contacts").select("id, name, phone, consent_status, do_not_call").eq("organization_id", membership.organization_id).order("name").limit(1000),
    supabase.from("ai_agents").select("id, name, status").eq("organization_id", membership.organization_id).neq("status", "archived").order("name"),
    supabase.from("campaign_contacts").select("campaign_id").eq("organization_id", membership.organization_id),
  ]);
  if (campaignResult.error || contactsResult.error || agentsResult.error) return <main className="min-h-screen bg-[#FAFAFC] p-6"><div className="mx-auto mt-20 flex max-w-xl gap-3 rounded-xl border border-amber-200 bg-white p-5 text-sm text-amber-900"><AlertCircle className="h-5 w-5 shrink-0" />Campaign management is not available yet. Apply the approved SambhashAI foundation migration.</div></main>;
  const targetCounts: Record<string, number> = {};
  for (const item of targetsResult.data ?? []) targetCounts[item.campaign_id] = (targetCounts[item.campaign_id] ?? 0) + 1;
  return <CampaignWorkspace organizationId={membership.organization_id} campaigns={(campaignResult.data as CampaignRecord[]) ?? []} contacts={(contactsResult.data as CampaignContact[]) ?? []} agents={(agentsResult.data as CampaignAgent[]) ?? []} targetCounts={targetCounts} />;
}
