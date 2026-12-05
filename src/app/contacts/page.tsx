import { redirect } from "next/navigation";
import { AlertCircle } from "lucide-react";
import ContactWorkspace, { type ContactRecord } from "@/components/contacts/ContactWorkspace";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export const dynamic = "force-dynamic";

export default async function ContactsPage() {
  if (!isSupabaseConfigured()) redirect("/login");
  const supabase = await createServerSupabaseClient();
  if (!supabase) redirect("/login");
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: membership } = await supabase.from("organization_members").select("organization_id").eq("user_id", user.id).eq("status", "active").limit(1).maybeSingle();
  if (!membership) redirect("/dashboard");
  const { data, error } = await supabase.from("contacts").select("*").eq("organization_id", membership.organization_id).order("created_at", { ascending: false });
  if (error) {
    return <main className="min-h-screen bg-[#FAFAFC] p-6"><div className="mx-auto mt-20 flex max-w-xl gap-3 rounded-xl border border-amber-200 bg-white p-5 text-sm text-amber-900"><AlertCircle className="h-5 w-5 shrink-0" /><p>Contacts are not available yet. Apply the approved SambhashAI foundation migration and reload this page.</p></div></main>;
  }
  return <ContactWorkspace organizationId={membership.organization_id} userId={user.id} initialContacts={(data as ContactRecord[]) ?? []} />;
}
