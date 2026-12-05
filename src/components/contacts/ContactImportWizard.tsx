"use client";

import { useMemo, useState, type ChangeEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, CheckCircle2, ChevronRight, Download, FileSpreadsheet, Loader2, Upload } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

export interface ExistingContact { phone: string }
type Column = "name" | "phone" | "email" | "company" | "location";
type ImportRow = { row_number: number; name: string; phone: string; email: string; company: string; location: string; row_data: Record<string, string> };
type InvalidRow = { row_number: number; error_message: string; row_data: Record<string, string> };
type Mapping = Record<Column, number>;
const requiredColumns: Column[] = ["name", "phone"];
const optionalColumns: Column[] = ["email", "company", "location"];
const normalizePhone = (value: string) => {
  let digits = value.trim().replace(/[\s()-]/g, "");
  if (/^[6-9]\d{9}$/.test(digits)) digits = `+91${digits}`;
  else if (/^91[6-9]\d{9}$/.test(digits)) digits = `+${digits}`;
  return /^\+91[6-9]\d{9}$/.test(digits) ? digits : "";
};

function parseCsv(source: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < source.length; i++) {
    const char = source[i];
    if (char === '"' && quoted && source[i + 1] === '"') { cell += '"'; i++; }
    else if (char === '"') quoted = !quoted;
    else if (char === "," && !quoted) { row.push(cell); cell = ""; }
    else if ((char === "\n" || char === "\r") && !quoted) {
      if (char === "\r" && source[i + 1] === "\n") i++;
      row.push(cell); cell = "";
      if (row.some((value) => value.trim())) rows.push(row);
      row = [];
    } else cell += char;
  }
  row.push(cell);
  if (row.some((value) => value.trim())) rows.push(row);
  if (quoted) throw new Error("The CSV contains an unclosed quoted value.");
  return rows;
}

function detectMapping(headers: string[]): Mapping {
  const find = (needles: string[]) => headers.findIndex((header) => needles.some((needle) => header.includes(needle)));
  return { name: find(["name", "full name", "contact"]), phone: find(["phone", "mobile", "number"]), email: find(["email", "e-mail"]), company: find(["company", "business", "organization"]), location: find(["location", "city", "address"]) };
}

export default function ContactImportWizard({ organizationId, userId, existingContacts }: { organizationId: string; userId: string; existingContacts: ExistingContact[] }) {
  const router = useRouter();
  const [headers, setHeaders] = useState<string[]>([]);
  const [sourceRows, setSourceRows] = useState<string[][]>([]);
  const [mapping, setMapping] = useState<Mapping>({ name: -1, phone: -1, email: -1, company: -1, location: -1 });
  const [file, setFile] = useState<File | null>(null);
  const [step, setStep] = useState(0);
  const [duplicateMode, setDuplicateMode] = useState<"skip" | "update">("skip");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [summary, setSummary] = useState<{ imported_rows: number; error_rows: number; duplicate_rows: number } | null>(null);
  const [invalidRows, setInvalidRows] = useState<InvalidRow[]>([]);

  function loadFile(event: ChangeEvent<HTMLInputElement>) {
    setError(null);
    const picked = event.target.files?.[0]; event.target.value = "";
    if (!picked) return;
    if (!picked.name.toLowerCase().endsWith(".csv") || picked.size > 25 * 1024 * 1024) return setError("Choose a CSV file smaller than 25 MB. Excel files are not supported by this importer yet.");
    setBusy(true);
    picked.text().then((text) => {
      const parsed = parseCsv(text);
      if (parsed.length < 2) throw new Error("Include a header row and at least one contact.");
      setFile(picked); setHeaders(parsed[0].map((value) => value.trim())); setSourceRows(parsed.slice(1)); setMapping(detectMapping(parsed[0].map((value) => value.toLowerCase().trim()))); setStep(1);
    }).catch((cause) => setError(cause instanceof Error ? cause.message : "Could not read this CSV file.")).finally(() => setBusy(false));
  }

  const validation = useMemo(() => {
    const valid: ImportRow[] = [];
    const invalid: InvalidRow[] = [];
    const existing = new Set(existingContacts.map((contact) => normalizePhone(contact.phone)).filter(Boolean));
    const seen = new Set<string>();
    let duplicateCount = 0;
    sourceRows.forEach((cells, index) => {
      const raw = Object.fromEntries(headers.map((header, cellIndex) => [header || `Column ${cellIndex + 1}`, cells[cellIndex] || ""]));
      const get = (column: Column) => mapping[column] >= 0 ? (cells[mapping[column]] || "").trim() : "";
      const name = get("name"); const phone = normalizePhone(get("phone")); const email = get("email");
      const issues: string[] = [];
      if (!name) issues.push("Name is required");
      if (!phone) issues.push("Valid Indian mobile number is required");
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) issues.push("Email address is invalid");
      const rowNumber = index + 2;
      if (issues.length) invalid.push({ row_number: rowNumber, error_message: issues.join("; "), row_data: raw });
      else {
        if (existing.has(phone) || seen.has(phone)) duplicateCount++;
        seen.add(phone);
        valid.push({ row_number: rowNumber, name, phone, email, company: get("company"), location: get("location"), row_data: raw });
      }
    });
    return { valid, invalid, duplicateCount };
  }, [existingContacts, headers, mapping, sourceRows]);

  async function importContacts() {
    if (!file) return;
    setError(null); setBusy(true);
    const supabase = createClient();
    if (!supabase) { setBusy(false); return setError("Supabase is not configured."); }
    let objectPath: string | null = null;
    let jobId: string | null = null;
    try {
      const safeName = file.name.replace(/[^a-z0-9._-]/gi, "_").slice(-100);
      objectPath = `${organizationId}/imports/${crypto.randomUUID()}-${safeName}`;
      const { error: uploadError } = await supabase.storage.from("contact-imports").upload(objectPath, file, { contentType: "text/csv", upsert: false });
      if (uploadError) throw uploadError;
      const { data: job, error: jobError } = await supabase.from("import_jobs").insert({
        organization_id: organizationId, created_by: userId, storage_bucket: "contact-imports", storage_path: objectPath,
        file_name: file.name, status: "validated", total_rows: sourceRows.length,
      }).select("id").single();
      if (jobError) throw jobError;
      jobId = job.id;
      const { data, error: rpcError } = await supabase.rpc("complete_contact_import", {
        p_import_job_id: jobId,
        p_valid_contacts: validation.valid,
        p_errors: validation.invalid,
        p_duplicate_mode: duplicateMode,
      });
      if (rpcError) throw rpcError;
      const result = data as { imported_rows: number; error_rows: number; duplicate_rows: number };
      setSummary(result); setInvalidRows(validation.invalid); setStep(3); router.refresh();
    } catch (cause) {
      if (jobId) await supabase.from("import_jobs").update({ status: "failed", updated_at: new Date().toISOString() }).eq("id", jobId);
      if (!jobId && objectPath) await supabase.storage.from("contact-imports").remove([objectPath]);
      setError(cause instanceof Error ? cause.message : "Import failed. No contacts were added.");
    } finally { setBusy(false); }
  }

  function downloadInvalid() {
    if (!invalidRows.length) return;
    const headersOut = [...headers, "Import error"];
    const cell = (value: unknown) => {
      const text = String(value ?? "");
      const safe = /^[\s]*[=+\-@]/.test(text) ? `'${text}` : text;
      return `"${safe.replace(/"/g, '""')}"`;
    };
    const lines = [headersOut.map(cell).join(","), ...invalidRows.map((row) => [...headers.map((header) => row.row_data[header] || ""), row.error_message].map(cell).join(","))];
    const url = URL.createObjectURL(new Blob([lines.join("\r\n")], { type: "text/csv;charset=utf-8" }));
    const anchor = document.createElement("a"); anchor.href = url; anchor.download = "sambhash-invalid-contacts.csv"; anchor.click(); URL.revokeObjectURL(url);
  }

  const steps = ["Upload", "Map columns", "Validate", "Import summary"];
  return <section className="mt-7"><p className="text-sm font-semibold text-indigo-600">Contact import</p><h1 className="mt-1 text-3xl font-bold tracking-tight">Import contacts</h1><p className="mt-2 text-sm text-slate-500">Upload CSV, map fields, review errors and duplicates, then import to your organization.</p>
    <ol className="mt-6 grid grid-cols-2 gap-2 sm:grid-cols-4">{steps.map((label, index) => <li key={label} className={`flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold ${step === index ? "bg-indigo-600 text-white" : step > index ? "bg-emerald-50 text-emerald-700" : "bg-white text-slate-400"}`}><span>{index + 1}</span>{label}{index < steps.length - 1 && <ChevronRight className="ml-auto hidden h-3 w-3 sm:block" />}</li>)}</ol>
    {error && <p role="alert" className="mt-5 flex gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700"><AlertCircle className="h-4 w-4 shrink-0" />{error}</p>}
    {step === 0 && <div className="mt-6 rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center"><FileSpreadsheet className="mx-auto h-9 w-9 text-indigo-500" /><h2 className="mt-3 font-semibold">Choose a CSV file</h2><p className="mt-1 text-sm text-slate-500">Maximum file size 25 MB. Columns for name and Indian mobile are required.</p><label className="mt-5 inline-flex cursor-pointer items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white">{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}Choose CSV<input type="file" accept=".csv,text/csv" onChange={loadFile} className="hidden" /></label></div>}
    {step === 1 && <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-5"><div className="flex flex-wrap justify-between gap-3"><div><h2 className="font-semibold">Map your columns</h2><p className="mt-1 text-xs text-slate-500">{file?.name} · {sourceRows.length} rows · {headers.length} columns</p></div><button onClick={() => { setFile(null); setStep(0); }} className="text-xs font-semibold text-slate-500 hover:text-slate-800">Choose another file</button></div><div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">{[...requiredColumns, ...optionalColumns].map((column) => <label key={column} className="text-xs font-semibold capitalize text-slate-700">{column}{requiredColumns.includes(column) && " *"}<select value={mapping[column]} onChange={(event) => setMapping((current) => ({ ...current, [column]: Number(event.target.value) }))} className="mt-1.5 block w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-sm font-normal"><option value={-1}>Not mapped</option>{headers.map((header, index) => <option key={`${header}-${index}`} value={index}>{header || `Column ${index + 1}`}</option>)}</select></label>)}</div><div className="mt-5 overflow-x-auto rounded-lg border border-slate-200"><table className="w-full min-w-[600px] text-left text-xs"><thead className="bg-slate-50 text-slate-500"><tr>{headers.map((header, index) => <th key={index} className="px-3 py-2 font-semibold">{header || `Column ${index + 1}`}</th>)}</tr></thead><tbody>{sourceRows.slice(0, 8).map((row, ri) => <tr key={ri} className="border-t border-slate-100">{headers.map((_, ci) => <td key={ci} className="max-w-56 truncate px-3 py-2 text-slate-600">{row[ci] || "—"}</td>)}</tr>)}</tbody></table></div><div className="mt-5 flex justify-end"><button disabled={requiredColumns.some((column) => mapping[column] < 0)} onClick={() => setStep(2)} className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">Continue to validation</button></div></div>}
    {step === 2 && <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-5"><h2 className="font-semibold">Validation summary</h2><div className="mt-4 grid gap-3 sm:grid-cols-3"><Stat label="Valid rows" value={validation.valid.length} /><Stat label="Invalid rows" value={validation.invalid.length} /><Stat label="Duplicate phone numbers" value={validation.duplicateCount} /></div><div className="mt-5"><label className="text-xs font-semibold text-slate-700">Duplicate handling<select value={duplicateMode} onChange={(event) => setDuplicateMode(event.target.value as "skip" | "update")} className="mt-1.5 block w-full max-w-sm rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm font-normal"><option value="skip">Skip existing contacts</option><option value="update">Update matching contact details</option></select></label><p className="mt-2 text-xs text-slate-500">Updates preserve existing consent and Do Not Call flags. Consent is never assumed from an import.</p></div>{validation.invalid.length > 0 && <div className="mt-5 max-h-56 overflow-auto rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">{validation.invalid.slice(0, 25).map((row) => <p key={row.row_number}>Row {row.row_number}: {row.error_message}</p>)}</div>}<div className="mt-5 flex flex-wrap justify-between gap-2"><button onClick={() => setStep(1)} className="rounded-lg px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50">Back to mapping</button><button disabled={busy || validation.valid.length === 0} onClick={importContacts} className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{busy && <Loader2 className="h-4 w-4 animate-spin" />}Upload privately and import {validation.valid.length} rows</button></div></div>}
    {step === 3 && summary && <div className="mt-6 rounded-2xl border border-emerald-200 bg-white p-6"><CheckCircle2 className="h-8 w-8 text-emerald-600" /><h2 className="mt-3 text-xl font-bold">Import completed</h2><div className="mt-4 grid gap-3 sm:grid-cols-3"><Stat label="Imported / updated" value={summary.imported_rows} /><Stat label="Duplicates skipped" value={summary.duplicate_rows} /><Stat label="Invalid rows" value={summary.error_rows} /></div><div className="mt-5 flex flex-wrap gap-3">{invalidRows.length > 0 && <button onClick={downloadInvalid} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700"><Download className="h-4 w-4" /> Download invalid report</button>}<Link href="/contacts" className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white">Return to contacts</Link></div></div>}
    <p className="mt-4 text-xs text-slate-400">This wizard currently accepts CSV files. XLS/XLSX support is not enabled yet.</p>
  </section>;
}

function Stat({ label, value }: { label: string; value: number }) { return <div className="rounded-xl bg-slate-50 p-4"><p className="text-xs text-slate-500">{label}</p><p className="mt-1 text-2xl font-bold text-slate-900">{value}</p></div>; }
