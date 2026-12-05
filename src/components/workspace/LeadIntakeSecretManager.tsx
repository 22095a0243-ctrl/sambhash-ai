"use client";

import { useState } from "react";
import { Check, Copy, KeyRound, LoaderCircle, RotateCw } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function LeadIntakeSecretManager({ configured, canManage, workspaceSlug }: { configured: boolean; canManage: boolean; workspaceSlug: string }) {
  const [secret, setSecret] = useState("");
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");

  async function generate() {
    if (configured && !window.confirm("Rotating this key immediately invalidates the old one. Continue?")) return;
    setBusy(true); setError(""); setSecret("");
    try {
      const response = await fetch("/api/workspace/lead-intake-secret", { method: "POST" });
      const body = (await response.json()) as { secret?: string; error?: string };
      if (!response.ok || !body.secret) throw new Error(body.error ?? "Could not create an intake secret.");
      setSecret(body.secret);
      setCopied(false);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not create an intake secret.");
    } finally {
      setBusy(false);
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(secret);
      setCopied(true);
    } catch {
      setError("Clipboard access is unavailable. Select and copy the key manually.");
    }
  }

  return <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"><div className="flex items-start gap-3"><span className="grid h-9 w-9 place-items-center rounded-lg bg-indigo-50 text-indigo-700"><KeyRound className="h-4 w-4"/></span><div><h2 className="text-sm font-semibold">Lead intake API key</h2><p className="mt-1 max-w-2xl text-xs leading-5 text-slate-500">Use this workspace-specific key to add leads through the API. The key is stored as a password hash and shown only once when generated.</p></div></div>
    <div className="mt-4 flex flex-wrap items-center gap-3"><span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${configured ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-800"}`}>{configured ? "Key configured" : "No key configured"}</span>{canManage ? <Button size="sm" variant="outline" disabled={busy} onClick={() => void generate()}>{busy ? <LoaderCircle className="h-3.5 w-3.5 animate-spin"/> : configured ? <RotateCw className="h-3.5 w-3.5"/> : <KeyRound className="h-3.5 w-3.5"/>}{configured ? "Rotate key" : "Generate key"}</Button> : <span className="text-xs text-slate-500">Ask a workspace owner or admin to manage this key.</span>}</div>
    {error && <p role="alert" className="mt-3 text-xs text-rose-700">{error}</p>}
    {secret && <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50/50 p-4"><p className="text-xs font-semibold text-emerald-900">Copy and save this key now. You can’t view it again.</p><div className="mt-2 flex items-center gap-2"><code className="min-w-0 flex-1 break-all rounded-lg border border-emerald-200 bg-white px-3 py-2 font-mono text-xs">{secret}</code><Button size="icon" variant="outline" aria-label="Copy intake key" onClick={() => void copy()}>{copied ? <Check className="h-4 w-4 text-emerald-700"/> : <Copy className="h-4 w-4"/>}</Button></div></div>}
    <div className="mt-5"><p className="text-xs font-semibold text-slate-700">Request example</p><pre className="mt-2 overflow-x-auto rounded-xl bg-slate-950 p-4 text-[11px] leading-5 text-slate-100"><code>{`curl -X POST "https://your-domain/api/lead-intake/${workspaceSlug}" \\\n  -H "Content-Type: application/json" \\\n  -H "X-Outpero-Lead-Secret: ${secret || "<your-workspace-secret>"}" \\\n  -d '{"name":"Aman Verma","phone":"+919876543210","consentStatus":"CONSENTED"}'`}</code></pre></div>
  </section>;
}
