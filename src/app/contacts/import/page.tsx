import Link from "next/link";
import { redirect } from "next/navigation";
import { AlertCircle, ArrowLeft } from "lucide-react";
import ContactImportWizard, { type ExistingContact } from "@/components/contacts/ContactImportWizard";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export const dynamic = "force-dynamic";

export default async function ContactImportPage() {
  if (!isSupabaseConfigured()) redirect("/login");
  const supabase = await createServerSupabaseClient();
  if (!supabase) redirect("/login");
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: membership } = await supabase.from("organization_members").select("organization_id, role").eq("user_id", user.id).eq("status", "active").limit(1).maybeSingle();
  if (!membership) redirect("/dashboard");
  if (!["organization_owner", "organization_admin", "manager"].includes(membership.role)) return <main className="min-h-screen bg-[#FAFAFC] p-6"><div className="mx-auto mt-20 max-w-xl rounded-xl border border-rose-200 bg-white p-5 text-sm text-rose-800">Your organization role cannot import contacts.</div></main>;
  const { data, error } = await supabase.from("contacts").select("phone").eq("organization_id", membership.organization_id);
  if (error) return <main className="min-h-screen bg-[#FAFAFC] p-6"><div className="mx-auto mt-20 flex max-w-xl gap-3 rounded-xl border border-amber-200 bg-white p-5 text-sm text-amber-900"><AlertCircle className="h-5 w-5 shrink-0" />Contact imports require the approved platform migration.</div></main>;
  return <main className="min-h-screen bg-[#FAFAFC] px-4 py-8 text-slate-900 sm:px-6"><div className="mx-auto max-w-5xl"><Link href="/contacts" className="inline-flex items-center gap-2 text-sm font-semibold text-slate-700"><ArrowLeft className="h-4 w-4" /> Contacts</Link><ContactImportWizard organizationId={membership.organization_id} userId={user.id} existingContacts={(data as ExistingContact[]) ?? []} /></div></main>;
}
