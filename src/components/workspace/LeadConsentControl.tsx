"use client";

import { useState } from "react";
import { Check, LoaderCircle, ShieldAlert } from "lucide-react";
import { useRouter } from "next/navigation";

type ConsentValue = "UNKNOWN" | "CONSENTED" | "REVOKED";

export default function LeadConsentControl({ leadId, initialStatus, initialWhatsappOptIn }: { leadId: string; initialStatus: ConsentValue; initialWhatsappOptIn: boolean }) {
  const router = useRouter();
  const [status, setStatus] = useState(initialStatus);
  const [whatsappOptIn, setWhatsappOptIn] = useState(initialWhatsappOptIn);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function update(next: ConsentValue) {
    setBusy(true); setError("");
    try {
      const response = await fetch(`/api/leads/${leadId}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ consentStatus: next }) });
      const body = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(body.error ?? "Could not update call consent.");
      setStatus(next);
      router.refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not update call consent.");
    } finally { setBusy(false); }
  }

  async function updateWhatsappOptIn(next: boolean) {
    setBusy(true); setError("");
    try {
      const response = await fetch(`/api/leads/${leadId}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ whatsappOptIn: next }) });
      const body = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(body.error ?? "Could not update WhatsApp consent.");
      setWhatsappOptIn(next); router.refresh();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Could not update WhatsApp consent."); }
    finally { setBusy(false); }
  }

  return <div className="mt-5 border-t border-slate-100 pt-4"><div className="flex flex-wrap items-center justify-between gap-2"><div><p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Call consent</p><p className={`mt-1 text-sm font-semibold ${status === "CONSENTED" ? "text-emerald-700" : status === "REVOKED" ? "text-rose-700" : "text-amber-700"}`}>{status === "CONSENTED" ? "Consent confirmed" : status === "REVOKED" ? "Consent revoked" : "Consent not confirmed"}</p></div><div className="flex gap-2"><button disabled={busy || status === "CONSENTED"} onClick={() => void update("CONSENTED")} className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-emerald-600 px-2.5 text-[11px] font-semibold text-white hover:bg-emerald-700 disabled:opacity-50">{busy ? <LoaderCircle className="h-3.5 w-3.5 animate-spin"/> : <Check className="h-3.5 w-3.5"/>}Confirm consent</button><button disabled={busy || status === "REVOKED"} onClick={() => void update("REVOKED")} className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 text-[11px] font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50"><ShieldAlert className="h-3.5 w-3.5"/>Revoke</button></div></div><label className="mt-4 flex items-start gap-2 text-xs leading-5 text-slate-600"><input type="checkbox" checked={whatsappOptIn} disabled={busy} onChange={(event) => void updateWhatsappOptIn(event.target.checked)} className="mt-1 accent-indigo-600"/><span>WhatsApp messages: customer has explicitly opted in to receive post-call template messages.</span></label>{error && <p role="alert" className="mt-2 text-[11px] text-rose-700">{error}</p>}</div>;
}
