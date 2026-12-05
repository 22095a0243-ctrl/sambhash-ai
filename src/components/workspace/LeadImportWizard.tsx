"use client";

import { useMemo, useRef, useState, type ChangeEvent } from "react";
import Link from "next/link";
import { ArrowLeft, Check, FileSpreadsheet, LoaderCircle, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";

type ImportField = "name" | "phone" | "email" | "company" | "source" | "notes" | "consentStatus";
type ReportRow = { rowNumber: number; name: string; phone: string; result: "imported" | "duplicate" | "duplicate_in_file" | "invalid"; detail: string };
type ImportResult = { counts: { imported: number; duplicate: number; duplicateInFile: number; invalid: number }; rows: ReportRow[] };

const fields: Array<{ key: ImportField; label: string; aliases: string[]; required?: boolean }> = [
  { key: "name", label: "Name", aliases: ["name", "full name", "lead name", "contact name"], required: true },
  { key: "phone", label: "Phone", aliases: ["phone", "phone number", "mobile", "mobile number", "telephone"], required: true },
  { key: "email", label: "Email", aliases: ["email", "email address"] },
  { key: "company", label: "Company", aliases: ["company", "business", "organization"] },
  { key: "source", label: "Source", aliases: ["source", "lead source", "campaign"] },
  { key: "notes", label: "Notes", aliases: ["notes", "note", "comments"] },
  { key: "consentStatus", label: "Call consent", aliases: ["call consent", "consent", "consent status", "phone consent"] },
];

function parseCsv(input: string): string[][] {
  const text = input.replace(/^\uFEFF/, "");
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (char === '"') {
      if (quoted && text[index + 1] === '"') { cell += '"'; index += 1; }
      else quoted = !quoted;
    } else if (char === "," && !quoted) {
      row.push(cell); cell = "";
    } else if ((char === "\n" || char === "\r") && !quoted) {
      if (char === "\r" && text[index + 1] === "\n") index += 1;
      row.push(cell); cell = "";
      if (row.some((value) => value.trim())) rows.push(row);
      row = [];
    } else {
      cell += char;
    }
  }
  row.push(cell);
  if (row.some((value) => value.trim())) rows.push(row);
  return rows;
}

function guessColumn(headers: string[], aliases: string[]) {
  return headers.findIndex((header) => aliases.includes(header.trim().toLowerCase().replace(/[_-]+/g, " ")));
}

function normalizeConsent(value: string): "UNKNOWN" | "CONSENTED" | "REVOKED" {
  const normalized = value.trim().toLowerCase();
  if (["yes", "true", "1", "consented", "approved"].includes(normalized)) return "CONSENTED";
  if (["no", "false", "0", "revoked", "opted out", "opt-out"].includes(normalized)) return "REVOKED";
  return "UNKNOWN";
}

export default function LeadImportWizard() {
  const inputRef = useRef<HTMLInputElement>(null);
  const [headers, setHeaders] = useState<string[]>([]);
  const [dataRows, setDataRows] = useState<string[][]>([]);
  const [mapping, setMapping] = useState<Record<ImportField, string>>({ name: "-1", phone: "-1", email: "-1", company: "-1", source: "-1", notes: "-1", consentStatus: "-1" });
  const [fileName, setFileName] = useState("");
  const [countryCode, setCountryCode] = useState("+91");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<ImportResult | null>(null);

  const mappedRows = useMemo(() => dataRows.map((row, index) => {
    const value = (key: ImportField) => {
      const column = Number(mapping[key]);
      return Number.isInteger(column) && column >= 0 ? (row[column] ?? "").trim() : "";
    };
    return { rowNumber: index + 2, name: value("name"), phone: value("phone"), email: value("email"), company: value("company"), source: value("source"), notes: value("notes"), consentStatus: normalizeConsent(value("consentStatus")) };
  }), [dataRows, mapping]);

  async function selectFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.currentTarget.value = "";
    setError(""); setResult(null); setHeaders([]); setDataRows([]); setFileName("");
    if (!file) return;
    if (!file.name.toLowerCase().endsWith(".csv")) { setError("Choose a .csv file."); return; }
    if (file.size > 5 * 1024 * 1024) { setError("CSV files must be smaller than 5 MB."); return; }
    try {
      const parsed = parseCsv(await file.text());
      if (parsed.length < 2 || parsed[0].length < 2) { setError("The CSV needs a header row and at least one lead."); return; }
      if (parsed.length > 1001) { setError("Import up to 1,000 rows at a time."); return; }
      const nextHeaders = parsed[0].map((header) => header.trim());
      setHeaders(nextHeaders);
      setDataRows(parsed.slice(1));
      setFileName(file.name);
      setMapping(Object.fromEntries(fields.map((field) => [field.key, String(guessColumn(nextHeaders, field.aliases))])) as Record<ImportField, string>);
    } catch {
      setError("Could not read this CSV file.");
    }
  }

  async function importRows() {
    if (Number(mapping.name) < 0 || Number(mapping.phone) < 0) { setError("Map both Name and Phone before importing."); return; }
    setBusy(true); setError(""); setResult(null);
    try {
      const response = await fetch("/api/leads/import", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ defaultCountryCode: countryCode, rows: mappedRows }) });
      const body = (await response.json()) as ImportResult | { error?: string };
      if (!response.ok || !("rows" in body)) throw new Error("error" in body && body.error ? body.error : "Could not import this CSV.");
      setResult(body);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Import failed.");
    } finally {
      setBusy(false);
    }
  }

  return <>
    <Link href="/workspace/leads" className="inline-flex items-center gap-2 text-xs font-semibold text-slate-500 hover:text-slate-900"><ArrowLeft className="h-4 w-4"/>Back to leads</Link>
    <div className="mt-4"><p className="text-xs font-semibold uppercase tracking-[0.14em] text-indigo-600">Lead management</p><h1 className="mt-2 text-2xl font-bold tracking-tight">Import leads</h1><p className="mt-1 text-sm text-slate-500">Upload a CSV, map its columns, and review duplicates before continuing.</p></div>
    {error && <p role="alert" className="mt-5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-sm text-rose-700">{error}</p>}
    <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"><h2 className="text-sm font-semibold">1. Choose a CSV file</h2><p className="mt-1 text-xs text-slate-500">Maximum 1,000 rows and 5 MB. Phone numbers will be stored in E.164 format.</p><input ref={inputRef} type="file" accept=".csv,text/csv" onChange={(event) => void selectFile(event)} className="sr-only"/><button onClick={() => inputRef.current?.click()} className="mt-4 flex min-h-28 w-full flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50/60 px-4 text-center hover:border-indigo-300 hover:bg-indigo-50/40"><FileSpreadsheet className="h-6 w-6 text-indigo-600"/><span className="mt-2 text-sm font-semibold">{fileName || "Select a CSV file"}</span><span className="mt-1 text-xs text-slate-500">Click to browse</span></button></section>
    {headers.length > 0 && <><section className="mt-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"><div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start"><div><h2 className="text-sm font-semibold">2. Map columns</h2><p className="mt-1 text-xs text-slate-500">Choose the CSV column that matches each lead field.</p></div><label className="text-xs font-semibold text-slate-600">Default country for local numbers<select value={countryCode} onChange={(event) => setCountryCode(event.target.value)} className="ml-2 h-9 rounded-lg border border-slate-200 bg-white px-2 text-xs"><option value="+91">India +91</option><option value="+1">US/Canada +1</option><option value="+44">UK +44</option><option value="+61">Australia +61</option></select></label></div><div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{fields.map((field) => <label key={field.key} className="text-xs font-semibold text-slate-700">{field.label}{field.required && <span className="text-rose-600"> *</span>}<select value={mapping[field.key]} onChange={(event) => setMapping((current) => ({ ...current, [field.key]: event.target.value }))} className="mt-1.5 block h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm font-normal"><option value="-1">Skip this column</option>{headers.map((header, index) => <option key={`${index}-${header}`} value={index}>{header || `Column ${index + 1}`}</option>)}</select></label>)}</div><div className="mt-5 overflow-x-auto"><table className="w-full min-w-[560px] text-left text-xs"><thead className="bg-slate-50 text-[10px] uppercase tracking-wide text-slate-500"><tr>{headers.slice(0, 6).map((header, index) => <th key={`${index}-${header}`} className="px-3 py-2">{header || `Column ${index + 1}`}</th>)}</tr></thead><tbody className="divide-y divide-slate-100">{dataRows.slice(0, 3).map((row, index) => <tr key={index}>{headers.slice(0, 6).map((_, column) => <td key={column} className="max-w-48 truncate px-3 py-2.5 text-slate-600">{row[column] || "—"}</td>)}</tr>)}</tbody></table></div><p className="mt-2 text-[11px] text-slate-400">Previewing 3 of {dataRows.length} data rows.</p></section>
      <div className="mt-5 flex flex-col justify-between gap-3 sm:flex-row sm:items-center"><p className="text-xs text-slate-500">Duplicate phones and invalid rows are reported and skipped.</p><Button disabled={busy} onClick={() => void importRows()}>{busy ? <LoaderCircle className="h-4 w-4 animate-spin"/> : <Upload className="h-4 w-4"/>}Import {dataRows.length} rows</Button></div></>}
    {result && <section className="mt-6 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"><div className="border-b border-slate-100 p-5"><div className="flex items-center gap-2"><span className="grid h-8 w-8 place-items-center rounded-full bg-emerald-50 text-emerald-700"><Check className="h-4 w-4"/></span><div><h2 className="text-sm font-semibold">Import report</h2><p className="mt-0.5 text-xs text-slate-500">{result.counts.imported} imported · {result.counts.duplicate + result.counts.duplicateInFile} duplicates · {result.counts.invalid} invalid</p></div><Link href="/workspace/leads" className="ml-auto text-xs font-semibold text-indigo-600">View leads →</Link></div><div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">{[["Imported", result.counts.imported, "text-emerald-700"], ["Already in workspace", result.counts.duplicate, "text-amber-700"], ["Repeated in CSV", result.counts.duplicateInFile, "text-amber-700"], ["Invalid", result.counts.invalid, "text-rose-700"]].map(([label, count, color]) => <div key={label} className="rounded-lg bg-slate-50 px-3 py-2"><p className="text-[10px] text-slate-500">{label}</p><p className={`mt-0.5 text-lg font-bold ${color}`}>{count}</p></div>)}</div></div><div className="max-h-96 overflow-auto"><table className="w-full min-w-[640px] text-left text-xs"><thead className="sticky top-0 bg-slate-50 uppercase tracking-wide text-slate-500"><tr><th className="px-4 py-2.5">CSV row</th><th className="px-3 py-2.5">Name</th><th className="px-3 py-2.5">Phone</th><th className="px-3 py-2.5">Result</th><th className="px-3 py-2.5">Details</th></tr></thead><tbody className="divide-y divide-slate-100">{result.rows.map((row) => <tr key={row.rowNumber}><td className="px-4 py-2.5 text-slate-500">{row.rowNumber}</td><td className="px-3 py-2.5 font-medium">{row.name || "—"}</td><td className="px-3 py-2.5 font-mono">{row.phone || "—"}</td><td className="px-3 py-2.5 capitalize">{row.result.replaceAll("_", " ")}</td><td className="px-3 py-2.5 text-slate-500">{row.detail}</td></tr>)}</tbody></table></div></section>}
  </>;
}
