"use client";

import { useState, useMemo, type FormEvent, type ChangeEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  PhoneCall,
  LogOut,
  Plus,
  Search,
  Upload,
  Download,
  Users,
  Flame,
  Clock,
  CheckCircle2,
  Trash2,
  X,
  MessageSquare,
  Phone,
  Building,
  Mail,
  AlertCircle,
  Loader2,
  Sparkles,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type {
  ActivityType,
  CrmActivity,
  CrmLead,
  LeadIntent,
  LeadStatus,
  UserProfile,
} from "@/types/crm";

interface CrmWorkspaceProps {
  userId: string;
  organizationId: string;
  profile: UserProfile;
  initialLeads: CrmLead[];
}

const LEAD_STATUSES: LeadStatus[] = [
  "New",
  "Contacted",
  "Interested",
  "Qualified",
  "Follow-Up",
  "Converted",
  "Lost",
];

const LEAD_INTENTS: LeadIntent[] = ["Hot", "Warm", "Cold"];

const STATUS_BADGE_STYLES: Record<LeadStatus, string> = {
  New: "bg-slate-100 text-slate-700 border-slate-200",
  Contacted: "bg-blue-50 text-blue-700 border-blue-200",
  Interested: "bg-violet-50 text-violet-700 border-violet-200",
  Qualified: "bg-indigo-50 text-indigo-700 border-indigo-200",
  "Follow-Up": "bg-amber-50 text-amber-700 border-amber-200",
  Converted: "bg-emerald-50 text-emerald-700 border-emerald-200",
  Lost: "bg-rose-50 text-rose-700 border-rose-200",
};

const INTENT_BADGE_STYLES: Record<LeadIntent, string> = {
  Hot: "bg-rose-50 text-rose-700 border-rose-200",
  Warm: "bg-amber-50 text-amber-700 border-amber-200",
  Cold: "bg-slate-100 text-slate-600 border-slate-200",
};

export default function CrmWorkspace({
  userId,
  organizationId,
  profile,
  initialLeads,
}: CrmWorkspaceProps) {
  const router = useRouter();
  const [leads, setLeads] = useState<CrmLead[]>(initialLeads);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<LeadStatus | "All">("All");
  const [viewMode, setViewMode] = useState<"table" | "pipeline">("table");
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Add Lead Modal state
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [savingLead, setSavingLead] = useState(false);
  const [newName, setNewName] = useState("");
  const [newPhone, setNewPhone] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newCompany, setNewCompany] = useState("");
  const [newStatus, setNewStatus] = useState<LeadStatus>("New");
  const [newIntent, setNewIntent] = useState<LeadIntent>("Warm");
  const [newSource, setNewSource] = useState("Manual");
  const [newNotes, setNewNotes] = useState("");

  // Selected Lead Drawer state
  const [selectedLead, setSelectedLead] = useState<CrmLead | null>(null);
  const [activities, setActivities] = useState<CrmActivity[]>([]);
  const [loadingActivities, setLoadingActivities] = useState(false);
  const [activityType, setActivityType] = useState<ActivityType>("note");
  const [activitySummary, setActivitySummary] = useState("");
  const [savingActivity, setSavingActivity] = useState(false);
  const [importingCsv, setImportingCsv] = useState(false);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const filteredLeads = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return leads.filter((lead) => {
      const matchesStatus =
        statusFilter === "All" || lead.status === statusFilter;
      if (!matchesStatus) return false;
      if (!q) return true;
      return (
        lead.name.toLowerCase().includes(q) ||
        lead.phone.toLowerCase().includes(q) ||
        (lead.email ?? "").toLowerCase().includes(q) ||
        (lead.company ?? "").toLowerCase().includes(q)
      );
    });
  }, [leads, searchQuery, statusFilter]);

  const stats = useMemo(() => {
    return {
      total: leads.length,
      hotOrQualified: leads.filter(
        (l) => l.intent === "Hot" || l.status === "Qualified"
      ).length,
      followUp: leads.filter((l) => l.status === "Follow-Up").length,
      converted: leads.filter((l) => l.status === "Converted").length,
    };
  }, [leads]);

  const handleSignOut = async () => {
    const supabase = createClient();
    if (supabase) {
      await supabase.auth.signOut();
    }
    router.push("/login");
    router.refresh();
  };

  const handleCreateLead = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    const supabase = createClient();
    if (!supabase) return;

    setSavingLead(true);
    try {
      const { data, error: insertError } = await supabase
        .from("crm_leads")
        .insert({
          user_id: userId,
          organization_id: organizationId,
          name: newName.trim(),
          phone: newPhone.trim(),
          email: newEmail.trim() || null,
          company: newCompany.trim() || null,
          status: newStatus,
          intent: newIntent,
          source: newSource.trim() || "Manual",
          notes: newNotes.trim() || null,
        })
        .select()
        .single();

      if (insertError) {
        setError(insertError.message);
        return;
      }

      if (data) {
        setLeads((prev) => [data as CrmLead, ...prev]);
        setIsAddOpen(false);
        setNewName("");
        setNewPhone("");
        setNewEmail("");
        setNewCompany("");
        setNewStatus("New");
        setNewIntent("Warm");
        setNewSource("Manual");
        setNewNotes("");
        showToast("Lead added to CRM.");
      }
    } finally {
      setSavingLead(false);
    }
  };

  const handleStatusChange = async (lead: CrmLead, nextStatus: LeadStatus) => {
    setError(null);
    const supabase = createClient();
    if (!supabase) return;

    const previous = lead.status;
    setLeads((prev) =>
      prev.map((item) =>
        item.id === lead.id ? { ...item, status: nextStatus } : item
      )
    );
    if (selectedLead?.id === lead.id) {
      setSelectedLead({ ...selectedLead, status: nextStatus });
    }

    const { error: updateError } = await supabase
      .from("crm_leads")
      .update({ status: nextStatus, updated_at: new Date().toISOString() })
      .eq("id", lead.id);

    if (updateError) {
      setError(updateError.message);
      setLeads((prev) =>
        prev.map((item) =>
          item.id === lead.id ? { ...item, status: previous } : item
        )
      );
      return;
    }

    await supabase.from("crm_activities").insert({
      user_id: userId,
      organization_id: organizationId,
      lead_id: lead.id,
      type: "status_change",
      summary: `Status changed from ${previous} to ${nextStatus}`,
    });
  };

  const handleDeleteLead = async (leadId: string) => {
    setError(null);
    const supabase = createClient();
    if (!supabase) return;

    const { error: deleteError } = await supabase
      .from("crm_leads")
      .delete()
      .eq("id", leadId);

    if (deleteError) {
      setError(deleteError.message);
      return;
    }

    setLeads((prev) => prev.filter((item) => item.id !== leadId));
    if (selectedLead?.id === leadId) {
      setSelectedLead(null);
      setActivities([]);
    }
    showToast("Lead removed.");
  };

  const openLeadDrawer = async (lead: CrmLead) => {
    setSelectedLead(lead);
    setActivities([]);
    const supabase = createClient();
    if (!supabase) return;

    setLoadingActivities(true);
    try {
      const { data, error: actError } = await supabase
        .from("crm_activities")
        .select("*")
        .eq("lead_id", lead.id)
        .eq("organization_id", organizationId)
        .order("created_at", { ascending: false });

      if (actError) {
        setError(actError.message);
        return;
      }

      setActivities((data as CrmActivity[]) ?? []);
    } finally {
      setLoadingActivities(false);
    }
  };

  const handleAddActivity = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!selectedLead || !activitySummary.trim()) return;
    setError(null);
    const supabase = createClient();
    if (!supabase) return;

    setSavingActivity(true);
    try {
      const { data, error: actError } = await supabase
        .from("crm_activities")
        .insert({
          user_id: userId,
          organization_id: organizationId,
          lead_id: selectedLead.id,
          type: activityType,
          summary: activitySummary.trim(),
        })
        .select()
        .single();

      if (actError) {
        setError(actError.message);
        return;
      }

      if (data) {
        setActivities((prev) => [data as CrmActivity, ...prev]);
        setActivitySummary("");
        showToast("Activity logged.");
      }
    } finally {
      setSavingActivity(false);
    }
  };

  const handleCsvImport = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setError(null);
    const supabase = createClient();
    if (!supabase) return;

    setImportingCsv(true);
    try {
      const text = await file.text();
      const lines = text
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean);

      if (lines.length < 2) {
        setError("CSV must contain a header row and at least one lead row.");
        return;
      }

      const headers = lines[0]
        .split(",")
        .map((h) => h.trim().toLowerCase().replace(/^"|"$/g, ""));

      const nameIdx = headers.findIndex((h) => h.includes("name"));
      const phoneIdx = headers.findIndex(
        (h) => h.includes("phone") || h.includes("mobile") || h.includes("number")
      );
      const emailIdx = headers.findIndex((h) => h.includes("email"));
      const companyIdx = headers.findIndex((h) => h.includes("company"));
      const notesIdx = headers.findIndex((h) => h.includes("note"));

      if (nameIdx === -1 || phoneIdx === -1) {
        setError("CSV header must include 'name' and 'phone' columns.");
        return;
      }

      const rows = lines
        .slice(1)
        .map((line) => {
          const cols = line
            .split(",")
            .map((c) => c.trim().replace(/^"|"$/g, ""));
          return {
            user_id: userId,
            organization_id: organizationId,
            name: cols[nameIdx] || "Unnamed Lead",
            phone: cols[phoneIdx] || "",
            email: emailIdx >= 0 ? cols[emailIdx] || null : null,
            company: companyIdx >= 0 ? cols[companyIdx] || null : null,
            notes: notesIdx >= 0 ? cols[notesIdx] || null : null,
            status: "New" as LeadStatus,
            intent: "Warm" as LeadIntent,
            source: "CSV Import",
          };
        })
        .filter((row) => row.phone.length > 0);

      if (rows.length === 0) {
        setError("No valid rows with phone numbers found in CSV.");
        return;
      }

      const { data, error: insertError } = await supabase
        .from("crm_leads")
        .insert(rows)
        .select();

      if (insertError) {
        setError(insertError.message);
        return;
      }

      if (data) {
        setLeads((prev) => [...(data as CrmLead[]), ...prev]);
        showToast(`Imported ${data.length} leads.`);
      }
    } finally {
      setImportingCsv(false);
    }
  };

  const handleExportCsv = () => {
    const header = ["Name", "Phone", "Email", "Company", "Status", "Intent", "Source", "Notes"];
    const csvRows = [
      header.join(","),
      ...filteredLeads.map((l) =>
        [
          l.name,
          l.phone,
          l.email ?? "",
          l.company ?? "",
          l.status,
          l.intent,
          l.source,
          (l.notes ?? "").replace(/"/g, '""'),
        ]
          .map((v) => `"${v}"`)
          .join(",")
      ),
    ];

    const blob = new Blob([csvRows.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "sambhash-crm-leads.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="min-h-screen bg-[#FAFAFC] text-slate-900">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 bg-white/90 backdrop-blur-md border-b border-slate-200/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <Link href="/" className="flex items-center gap-2.5 flex-shrink-0">
              <div className="w-8 h-8 rounded-lg bg-indigo-600 flex items-center justify-center text-white shadow-sm">
                <PhoneCall className="w-4 h-4" />
              </div>
              <span className="font-bold text-base sm:text-lg tracking-tight text-slate-900">
                Sambhash AI
              </span>
            </Link>
            <span className="hidden sm:inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-indigo-50 text-indigo-700 border border-indigo-100">
              CRM Workspace
            </span>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <span className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium bg-slate-100 text-slate-600 border border-slate-200">
              <Sparkles className="w-3 h-3 text-indigo-500" />
              Plivo Voice: Connect Later
            </span>

            <div className="hidden sm:block text-right">
              <div className="text-xs font-semibold text-slate-900 truncate max-w-[160px]">
                {profile.full_name || profile.email || "Workspace User"}
              </div>
              <div className="text-[11px] text-slate-500 truncate max-w-[160px]">
                {profile.company_name || profile.email}
              </div>
            </div>

            <button
              type="button"
              onClick={handleSignOut}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
        {/* Notifications */}
        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs sm:text-sm text-rose-700 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 flex-shrink-0" />
              <span>{error}</span>
            </div>
            <button onClick={() => setError(null)} className="text-rose-500 hover:text-rose-700">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {toast && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs sm:text-sm text-emerald-700 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
            <span>{toast}</span>
          </div>
        )}

        {/* KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-5">
          <div className="rounded-2xl bg-white border border-slate-200/90 p-4 sm:p-5 shadow-xs">
            <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
              <span>Total Leads</span>
              <Users className="w-4 h-4 text-indigo-600" />
            </div>
            <div className="mt-2 text-2xl sm:text-3xl font-bold text-slate-900">
              {stats.total}
            </div>
          </div>

          <div className="rounded-2xl bg-white border border-slate-200/90 p-4 sm:p-5 shadow-xs">
            <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
              <span>Hot / Qualified</span>
              <Flame className="w-4 h-4 text-rose-500" />
            </div>
            <div className="mt-2 text-2xl sm:text-3xl font-bold text-slate-900">
              {stats.hotOrQualified}
            </div>
          </div>

          <div className="rounded-2xl bg-white border border-slate-200/90 p-4 sm:p-5 shadow-xs">
            <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
              <span>Follow-Ups</span>
              <Clock className="w-4 h-4 text-amber-500" />
            </div>
            <div className="mt-2 text-2xl sm:text-3xl font-bold text-slate-900">
              {stats.followUp}
            </div>
          </div>

          <div className="rounded-2xl bg-white border border-slate-200/90 p-4 sm:p-5 shadow-xs">
            <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
              <span>Converted</span>
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            </div>
            <div className="mt-2 text-2xl sm:text-3xl font-bold text-slate-900">
              {stats.converted}
            </div>
          </div>
        </div>

        {/* Controls Bar */}
        <div className="rounded-2xl bg-white border border-slate-200/90 p-4 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by name, phone, email, or company..."
                className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 cursor-pointer transition-colors">
                {importingCsv ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Upload className="w-3.5 h-3.5" />
                )}
                <span>Import CSV</span>
                <input
                  type="file"
                  accept=".csv"
                  onChange={handleCsvImport}
                  className="hidden"
                />
              </label>

              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export</span>
              </button>

              <button
                type="button"
                onClick={() => setIsAddOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 shadow-xs transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Lead</span>
              </button>
            </div>
          </div>

          {/* Status Filter Pills */}
          <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none pb-1">
            {(["All", ...LEAD_STATUSES] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1 rounded-full text-xs font-semibold whitespace-nowrap border transition-colors ${
                  statusFilter === st
                    ? "bg-indigo-600 text-white border-indigo-600"
                    : "bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100"
                }`}
              >
                {st}
              </button>
            ))}
            <div className="ml-auto hidden shrink-0 gap-1 md:flex">
              <button type="button" onClick={() => setViewMode("table")} className={`rounded-full border px-3 py-1 text-xs font-semibold ${viewMode === "table" ? "border-indigo-600 bg-indigo-600 text-white" : "border-slate-200 bg-white text-slate-600"}`}>Table</button>
              <button type="button" onClick={() => setViewMode("pipeline")} className={`rounded-full border px-3 py-1 text-xs font-semibold ${viewMode === "pipeline" ? "border-indigo-600 bg-indigo-600 text-white" : "border-slate-200 bg-white text-slate-600"}`}>Pipeline</button>
            </div>
          </div>
        </div>

        {/* Leads List */}
        {filteredLeads.length === 0 ? (
          <div className="rounded-2xl bg-white border border-slate-200/90 p-10 text-center shadow-xs">
            <Users className="w-10 h-10 text-slate-300 mx-auto mb-3" />
            <h3 className="text-base font-semibold text-slate-900">
              No leads found
            </h3>
            <p className="text-xs sm:text-sm text-slate-500 mt-1 max-w-md mx-auto">
              Add your first lead manually or import a CSV contact list to start tracking prospects in Supabase.
            </p>
            <button
              type="button"
              onClick={() => setIsAddOpen(true)}
              className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add First Lead</span>
            </button>
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            {viewMode === "table" && <div className="hidden md:block rounded-2xl bg-white border border-slate-200/90 shadow-xs overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600 uppercase tracking-wider">
                      <th className="py-3.5 px-4">Lead</th>
                      <th className="py-3.5 px-4">Phone</th>
                      <th className="py-3.5 px-4">Company</th>
                      <th className="py-3.5 px-4">Status</th>
                      <th className="py-3.5 px-4">Intent</th>
                      <th className="py-3.5 px-4">Source</th>
                      <th className="py-3.5 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredLeads.map((lead) => (
                      <tr
                        key={lead.id}
                        className="hover:bg-slate-50/80 transition-colors"
                      >
                        <td className="py-3.5 px-4">
                          <button
                            type="button"
                            onClick={() => openLeadDrawer(lead)}
                            className="text-left group"
                          >
                            <div className="font-semibold text-slate-900 group-hover:text-indigo-600">
                              {lead.name}
                            </div>
                            {lead.email && (
                              <div className="text-xs text-slate-500">{lead.email}</div>
                            )}
                          </button>
                        </td>
                        <td className="py-3.5 px-4 font-mono text-xs text-slate-700">
                          {lead.phone}
                        </td>
                        <td className="py-3.5 px-4 text-xs text-slate-600">
                          {lead.company || "—"}
                        </td>
                        <td className="py-3.5 px-4">
                          <select
                            value={lead.status}
                            onChange={(e) =>
                              handleStatusChange(lead, e.target.value as LeadStatus)
                            }
                            className={`text-xs font-semibold px-2.5 py-1 rounded-full border cursor-pointer focus:outline-none ${STATUS_BADGE_STYLES[lead.status]}`}
                          >
                            {LEAD_STATUSES.map((st) => (
                              <option key={st} value={st}>
                                {st}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="py-3.5 px-4">
                          <span
                            className={`inline-flex text-xs font-semibold px-2.5 py-0.5 rounded-full border ${INTENT_BADGE_STYLES[lead.intent]}`}
                          >
                            {lead.intent}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-xs text-slate-500">
                          {lead.source}
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => openLeadDrawer(lead)}
                              className="text-xs font-semibold text-indigo-600 hover:text-indigo-700"
                            >
                              Details
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteLead(lead.id)}
                              className="text-slate-400 hover:text-rose-600 p-1"
                              title="Delete lead"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>}

            {viewMode === "pipeline" && <div className="hidden md:flex gap-3 overflow-x-auto pb-3">
              {LEAD_STATUSES.map((stage) => {
                const stageLeads = filteredLeads.filter((lead) => lead.status === stage);
                return <section key={stage} className="w-64 shrink-0 rounded-xl border border-slate-200 bg-slate-100/70 p-3">
                  <div className="mb-3 flex items-center justify-between"><h3 className="text-xs font-bold uppercase tracking-wide text-slate-600">{stage}</h3><span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-500">{stageLeads.length}</span></div>
                  <div className="space-y-2">{stageLeads.map((lead) => <article key={lead.id} className="rounded-lg border border-slate-200 bg-white p-3 shadow-xs"><button type="button" onClick={() => openLeadDrawer(lead)} className="block w-full text-left"><p className="truncate text-xs font-bold text-slate-900">{lead.name}</p><p className="mt-1 font-mono text-[10px] text-slate-500">{lead.phone}</p>{lead.company && <p className="mt-1 truncate text-[10px] text-slate-500">{lead.company}</p>}</button><div className="mt-2 flex items-center justify-between"><span className={`rounded-full border px-1.5 py-0.5 text-[9px] font-semibold ${INTENT_BADGE_STYLES[lead.intent]}`}>{lead.intent}</span><select aria-label={`Change ${lead.name} stage`} value={lead.status} onChange={(e) => handleStatusChange(lead, e.target.value as LeadStatus)} className="max-w-28 rounded border border-slate-200 px-1 py-1 text-[9px] text-slate-600">{LEAD_STATUSES.map((item) => <option key={item} value={item}>{item}</option>)}</select></div></article>)}</div>
                </section>;
              })}
            </div>}

            {/* Mobile Cards */}
            <div className="md:hidden space-y-3">
              {filteredLeads.map((lead) => (
                <div
                  key={lead.id}
                  className="rounded-2xl bg-white border border-slate-200/90 p-4 shadow-xs space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => openLeadDrawer(lead)}
                      className="text-left"
                    >
                      <div className="font-bold text-sm text-slate-900">
                        {lead.name}
                      </div>
                      <div className="text-xs font-mono text-slate-600 mt-0.5">
                        {lead.phone}
                      </div>
                    </button>
                    <span
                      className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${INTENT_BADGE_STYLES[lead.intent]}`}
                    >
                      {lead.intent}
                    </span>
                  </div>

                  {lead.company && (
                    <div className="text-xs text-slate-500 flex items-center gap-1.5">
                      <Building className="w-3.5 h-3.5" />
                      <span>{lead.company}</span>
                    </div>
                  )}

                  <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                    <select
                      value={lead.status}
                      onChange={(e) =>
                        handleStatusChange(lead, e.target.value as LeadStatus)
                      }
                      className={`text-xs font-semibold px-2.5 py-1 rounded-full border ${STATUS_BADGE_STYLES[lead.status]}`}
                    >
                      {LEAD_STATUSES.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openLeadDrawer(lead)}
                        className="text-xs font-semibold text-indigo-600"
                      >
                        Timeline →
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteLead(lead.id)}
                        className="text-slate-400 hover:text-rose-600 p-1"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </main>

      {/* Add Lead Modal */}
      {isAddOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/60 backdrop-blur-xs">
          <div className="w-full max-w-md max-h-[90vh] overflow-y-auto bg-white rounded-2xl border border-slate-200 shadow-2xl p-5 sm:p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold text-slate-900">Add New Lead</h2>
              <button
                type="button"
                onClick={() => setIsAddOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateLead} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Full Name *
                </label>
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Rohan Sharma"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Phone Number *
                </label>
                <input
                  type="tel"
                  required
                  value={newPhone}
                  onChange={(e) => setNewPhone(e.target.value)}
                  placeholder="+91 98765 43210"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Email
                  </label>
                  <input
                    type="email"
                    value={newEmail}
                    onChange={(e) => setNewEmail(e.target.value)}
                    placeholder="rohan@company.in"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Company
                  </label>
                  <input
                    type="text"
                    value={newCompany}
                    onChange={(e) => setNewCompany(e.target.value)}
                    placeholder="Apex Realty"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Status
                  </label>
                  <select
                    value={newStatus}
                    onChange={(e) => setNewStatus(e.target.value as LeadStatus)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    {LEAD_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Intent
                  </label>
                  <select
                    value={newIntent}
                    onChange={(e) => setNewIntent(e.target.value as LeadIntent)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    {LEAD_INTENTS.map((intent) => (
                      <option key={intent} value={intent}>
                        {intent}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Source
                </label>
                <input
                  type="text"
                  value={newSource}
                  onChange={(e) => setNewSource(e.target.value)}
                  placeholder="Website Form / Meta Ads / Manual"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Notes
                </label>
                <textarea
                  rows={2}
                  value={newNotes}
                  onChange={(e) => setNewNotes(e.target.value)}
                  placeholder="Interested in 3BHK site visit this weekend..."
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsAddOpen(false)}
                  className="px-4 py-2 rounded-lg text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingLead}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60"
                >
                  {savingLead && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Save Lead</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Lead Detail & Activity Drawer */}
      {selectedLead && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/50 backdrop-blur-xs">
          <div className="w-full max-w-md bg-white h-full overflow-y-auto shadow-2xl border-l border-slate-200 p-5 sm:p-6 flex flex-col justify-between">
            <div className="space-y-5">
              <div className="flex items-start justify-between gap-2 pb-4 border-b border-slate-100">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">
                    {selectedLead.name}
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Source: {selectedLead.source}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedLead(null)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-2 text-xs text-slate-600">
                <div className="flex items-center gap-2">
                  <Phone className="w-3.5 h-3.5 text-slate-400" />
                  <span className="font-mono font-semibold text-slate-800">
                    {selectedLead.phone}
                  </span>
                </div>
                {selectedLead.email && (
                  <div className="flex items-center gap-2">
                    <Mail className="w-3.5 h-3.5 text-slate-400" />
                    <span>{selectedLead.email}</span>
                  </div>
                )}
                {selectedLead.company && (
                  <div className="flex items-center gap-2">
                    <Building className="w-3.5 h-3.5 text-slate-400" />
                    <span>{selectedLead.company}</span>
                  </div>
                )}
              </div>

              {selectedLead.notes && (
                <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3 text-xs text-slate-700">
                  <div className="font-semibold text-slate-900 mb-1">Lead Notes</div>
                  <p>{selectedLead.notes}</p>
                </div>
              )}

              {/* Log Activity Form */}
              <form
                onSubmit={handleAddActivity}
                className="rounded-xl border border-slate-200 p-3.5 space-y-2.5 bg-slate-50/50"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-800">
                    Log Activity
                  </span>
                  <select
                    value={activityType}
                    onChange={(e) =>
                      setActivityType(e.target.value as ActivityType)
                    }
                    className="text-xs border border-slate-200 rounded-md px-2 py-1 bg-white"
                  >
                    <option value="note">Note</option>
                    <option value="call">Call Log</option>
                    <option value="whatsapp">WhatsApp</option>
                  </select>
                </div>
                <textarea
                  rows={2}
                  required
                  value={activitySummary}
                  onChange={(e) => setActivitySummary(e.target.value)}
                  placeholder="Write call summary, follow-up date, or customer feedback..."
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
                <button
                  type="submit"
                  disabled={savingActivity}
                  className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60"
                >
                  {savingActivity && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Save Activity</span>
                </button>
              </form>

              {/* Activity Timeline */}
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3">
                  Activity Timeline
                </h3>
                {loadingActivities ? (
                  <div className="flex items-center gap-2 text-xs text-slate-500 py-4">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Loading timeline...</span>
                  </div>
                ) : activities.length === 0 ? (
                  <p className="text-xs text-slate-400 py-2">
                    No activity logged yet.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {activities.map((act) => (
                      <div
                        key={act.id}
                        className="rounded-xl border border-slate-200/80 p-3 text-xs bg-white"
                      >
                        <div className="flex items-center justify-between text-[11px] font-semibold text-indigo-600 mb-1">
                          <span className="inline-flex items-center gap-1 uppercase">
                            <MessageSquare className="w-3 h-3" />
                            {act.type.replace("_", " ")}
                          </span>
                          <span className="text-slate-400 font-normal">
                            {new Date(act.created_at).toLocaleString()}
                          </span>
                        </div>
                        <p className="text-slate-700 leading-relaxed">
                          {act.summary}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
