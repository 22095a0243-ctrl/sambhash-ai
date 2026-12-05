"use client";

import { useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { AlertCircle, ArrowLeft, Download, FileUp, Loader2, Plus, Search, Trash2, Users } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

export interface ContactRecord {
  id: string;
  organization_id: string;
  name: string;
  phone: string;
  email: string | null;
  company: string | null;
  location: string | null;
  lead_status: string;
  tags: string[];
  notes: string | null;
  consent_status: "unknown" | "consented" | "withdrawn";
  do_not_call: boolean;
  created_at: string;
}

const indianPhonePattern = /^(?:\+91)?[6-9]\d{9}$/;
const cleanPhone = (value: string) => value.replace(/[\s()-]/g, "");
const csvCell = (value: unknown) => {
  const text = String(value ?? "");
  const safe = /^[\s]*[=+\-@]/.test(text) ? `'${text}` : text;
  return `"${safe.replace(/"/g, '""')}"`;
};

export default function ContactWorkspace({ organizationId, userId, initialContacts }: { organizationId: string; userId: string; initialContacts: ContactRecord[] }) {
  const [contacts, setContacts] = useState(initialContacts);
  const [search, setSearch] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [company, setCompany] = useState("");
  const [location, setLocation] = useState("");
  const [consented, setConsented] = useState(false);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return contacts;
    return contacts.filter((contact) => [contact.name, contact.phone, contact.email, contact.company, contact.location, ...contact.tags].some((value) => String(value ?? "").toLowerCase().includes(term)));
  }, [contacts, search]);

  async function addContact(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    const normalizedPhone = cleanPhone(phone);
    if (!indianPhonePattern.test(normalizedPhone)) {
      setError("Enter a valid Indian mobile number, such as +91 98765 43210.");
      return;
    }
    if (contacts.some((contact) => cleanPhone(contact.phone) === normalizedPhone)) {
      setError("A contact with this phone number already exists in this organization.");
      return;
    }
    const supabase = createClient();
    if (!supabase) return setError("Supabase is not configured.");
    setLoading(true);
    try {
      const { data, error: insertError } = await supabase.from("contacts").insert({
        organization_id: organizationId,
        created_by: userId,
        name: name.trim(),
        phone: normalizedPhone.length === 10 ? `+91${normalizedPhone}` : normalizedPhone,
        email: email.trim() || null,
        company: company.trim() || null,
        location: location.trim() || null,
        consent_status: consented ? "consented" : "unknown",
        consent_recorded_at: consented ? new Date().toISOString() : null,
      }).select("*").single();
      if (insertError) {
        setError(insertError.code === "23505" ? "A contact with this phone number already exists." : insertError.message);
        return;
      }
      if (data) setContacts((current) => [data as ContactRecord, ...current]);
      setName(""); setPhone(""); setEmail(""); setCompany(""); setLocation(""); setConsented(false); setShowForm(false);
    } finally {
      setLoading(false);
    }
  }

  async function deleteContact(contact: ContactRecord) {
    if (!window.confirm(`Delete ${contact.name} from this organization?`)) return;
    const supabase = createClient();
    if (!supabase) return;
    const { error: deleteError } = await supabase.from("contacts").delete().eq("id", contact.id).eq("organization_id", organizationId);
    if (deleteError) setError(deleteError.message);
    else setContacts((current) => current.filter((item) => item.id !== contact.id));
  }

  function exportCsv() {
    const header = ["Name", "Phone", "Email", "Company", "Location", "Lead Status", "Tags", "Consent", "Do Not Call", "Notes"];
    const rows = filtered.map((item) => [item.name, item.phone, item.email, item.company, item.location, item.lead_status, item.tags.join("; "), item.consent_status, item.do_not_call ? "Yes" : "No", item.notes].map(csvCell).join(","));
    const blob = new Blob([[header.map(csvCell).join(","), ...rows].join("\r\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a"); anchor.href = url; anchor.download = "sambhash-contacts.csv"; anchor.click(); URL.revokeObjectURL(url);
  }

  return (
    <main className="min-h-screen bg-[#FAFAFC] text-slate-900">
      <header className="border-b border-slate-200 bg-white"><div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4 sm:px-6 lg:px-8"><Link href="/dashboard" className="inline-flex items-center gap-2 text-sm font-semibold text-slate-700"><ArrowLeft className="h-4 w-4" /> Workspace</Link><span className="text-sm text-slate-500">{contacts.length} contacts</span></div></header>
      <section className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end"><div><p className="text-sm font-semibold text-indigo-600">Customer CRM</p><h1 className="mt-1 text-3xl font-bold tracking-tight">Contacts</h1><p className="mt-2 text-sm text-slate-500">Organization contacts and calling consent in one place.</p></div><div className="flex flex-wrap gap-2"><Link href="/contacts/import" className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"><FileUp className="h-4 w-4" /> Import CSV</Link><button onClick={exportCsv} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"><Download className="h-4 w-4" /> Export CSV</button><button onClick={() => setShowForm((value) => !value)} className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-3 py-2 text-sm font-semibold text-white hover:bg-indigo-700"><Plus className="h-4 w-4" /> Add contact</button></div></div>
        {error && <div role="alert" className="mt-5 flex gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700"><AlertCircle className="h-4 w-4 shrink-0" />{error}</div>}
        {showForm && <form onSubmit={addContact} className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"><Field label="Name" value={name} onChange={setName} required /><Field label="Indian mobile" value={phone} onChange={setPhone} placeholder="+91 98765 43210" required /><Field label="Email" value={email} onChange={setEmail} type="email" /><Field label="Company" value={company} onChange={setCompany} /><Field label="Location" value={location} onChange={setLocation} /><label className="flex items-center gap-2 self-end pb-2 text-sm text-slate-700"><input type="checkbox" checked={consented} onChange={(event) => setConsented(event.target.checked)} className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500" /> I have recorded consent</label></div><p className="mt-3 text-xs text-slate-500">New contacts without confirmed consent stay marked unknown and must be excluded by campaign checks.</p><div className="mt-4 flex justify-end gap-2"><button type="button" onClick={() => setShowForm(false)} className="rounded-lg px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50">Cancel</button><button disabled={loading} className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">{loading && <Loader2 className="h-4 w-4 animate-spin" />}Save contact</button></div></form>}
        <div className="mt-6 rounded-2xl border border-slate-200 bg-white shadow-sm"><div className="flex flex-col gap-3 border-b border-slate-100 p-4 sm:flex-row sm:items-center sm:justify-between"><div className="relative w-full sm:max-w-sm"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search name, phone, company..." className="w-full rounded-lg border border-slate-200 py-2 pl-9 pr-3 text-sm outline-none focus:ring-2 focus:ring-indigo-500" /></div><span className="text-xs text-slate-500">Showing {filtered.length} of {contacts.length}</span></div>
          {filtered.length === 0 ? <div className="px-4 py-16 text-center"><Users className="mx-auto h-8 w-8 text-slate-300" /><p className="mt-3 font-semibold text-slate-800">{search ? "No matching contacts" : "No contacts yet"}</p><p className="mt-1 text-sm text-slate-500">Add a contact to start building your organization list.</p></div> : <div className="overflow-x-auto"><table className="w-full min-w-[780px] text-left text-sm"><thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500"><tr><th className="px-4 py-3 font-semibold">Contact</th><th className="px-4 py-3 font-semibold">Phone</th><th className="px-4 py-3 font-semibold">Company</th><th className="px-4 py-3 font-semibold">Consent</th><th className="px-4 py-3 font-semibold">Status</th><th className="px-4 py-3" /></tr></thead><tbody className="divide-y divide-slate-100">{filtered.map((contact) => <tr key={contact.id} className="hover:bg-slate-50/80"><td className="px-4 py-3"><p className="font-semibold text-slate-900">{contact.name}</p><p className="text-xs text-slate-500">{contact.email || contact.location || "—"}</p></td><td className="px-4 py-3 font-mono text-xs text-slate-700">{contact.phone}</td><td className="px-4 py-3 text-slate-600">{contact.company || "—"}</td><td className="px-4 py-3"><span className={`rounded-full px-2 py-1 text-[11px] font-semibold ${contact.do_not_call || contact.consent_status !== "consented" ? "bg-amber-50 text-amber-700" : "bg-emerald-50 text-emerald-700"}`}>{contact.do_not_call ? "Do not call" : contact.consent_status}</span></td><td className="px-4 py-3 text-xs text-slate-600">{contact.lead_status}</td><td className="px-4 py-3 text-right"><button onClick={() => deleteContact(contact)} aria-label={`Delete ${contact.name}`} className="rounded-md p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600"><Trash2 className="h-4 w-4" /></button></td></tr>)}</tbody></table></div>}
        </div>
      </section>
    </main>
  );
}

function Field({ label, value, onChange, type = "text", placeholder, required = false }: { label: string; value: string; onChange: (value: string) => void; type?: string; placeholder?: string; required?: boolean }) {
  return <label className="block text-xs font-semibold text-slate-700">{label}<input type={type} required={required} value={value} placeholder={placeholder} onChange={(event) => onChange(event.target.value)} className="mt-1.5 block w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm font-normal outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500" /></label>;
}
