"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, ArrowLeft, CheckCircle2, Loader2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

export interface PricingRule { id: string; tier: "basic" | "standard" | "premium"; rate_per_minute: number | string; minimum_recharge: number | string; effective_from: string; effective_to: string | null; configured_by: string | null }
const tiers: PricingRule["tier"][] = ["basic", "standard", "premium"];
const inr = (value: number | string) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: 2, maximumFractionDigits: 4 }).format(Number(value));

export default function AdminPricingWorkspace({ initialRules }: { initialRules: PricingRule[] }) {
  const router = useRouter();
  const rules = initialRules;
  const [tier, setTier] = useState<PricingRule["tier"]>("basic");
  const [rate, setRate] = useState("");
  const [minimumRecharge, setMinimumRecharge] = useState("0");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(null); setNotice(null);
    const supabase = createClient(); if (!supabase) return setError("Supabase is not configured.");
    setBusy(true);
    try {
      const { error: rpcError } = await supabase.rpc("admin_set_pricing", {
        p_tier: tier,
        p_rate_per_minute: Number(rate),
        p_minimum_recharge: Number(minimumRecharge),
        p_request_id: `pricing:${crypto.randomUUID()}`,
      });
      if (rpcError) throw rpcError;
      setNotice(`${tier} pricing updated. The prior rate remains available as history.`);
      setRate(""); router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Pricing update failed.");
    } finally { setBusy(false); }
  }

  return <main className="min-h-screen bg-slate-950 text-slate-100"><header className="border-b border-slate-800 bg-slate-900"><div className="mx-auto max-w-7xl px-4 py-4 sm:px-6 lg:px-8"><Link href="/admin/dashboard" className="inline-flex items-center gap-2 text-sm font-semibold text-slate-300"><ArrowLeft className="h-4 w-4" /> Platform overview</Link></div></header><section className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8"><p className="text-sm font-semibold text-indigo-300">Platform configuration</p><h1 className="mt-1 text-3xl font-bold">Pricing rules</h1><p className="mt-2 text-sm text-slate-400">Rates are versioned; existing calls and transactions keep their snapshots.</p>
    <div className="mt-6 grid gap-6 xl:grid-cols-[0.8fr_1.2fr]"><form onSubmit={save} className="h-fit rounded-2xl border border-slate-800 bg-slate-900 p-5"><h2 className="font-semibold">Publish a rate</h2>{error && <p role="alert" className="mt-4 flex gap-2 rounded-lg border border-rose-900 bg-rose-950/60 p-3 text-sm text-rose-200"><AlertCircle className="h-4 w-4 shrink-0" />{error}</p>}{notice && <p role="status" className="mt-4 flex gap-2 rounded-lg border border-emerald-900 bg-emerald-950/60 p-3 text-sm text-emerald-200"><CheckCircle2 className="h-4 w-4 shrink-0" />{notice}</p>}
      <label className="mt-4 block text-xs font-semibold text-slate-300">Tier<select value={tier} onChange={(event) => setTier(event.target.value as PricingRule["tier"])} className="mt-1.5 block w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm font-normal capitalize">{tiers.map((value) => <option key={value} value={value}>{value}</option>)}</select></label>
      <label className="mt-4 block text-xs font-semibold text-slate-300">Price per minute (INR)<input required type="number" min="0.0001" step="0.0001" value={rate} onChange={(event) => setRate(event.target.value)} className="mt-1.5 block w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm font-normal" /></label>
      <label className="mt-4 block text-xs font-semibold text-slate-300">Minimum recharge (INR)<input required type="number" min="0" step="0.01" value={minimumRecharge} onChange={(event) => setMinimumRecharge(event.target.value)} className="mt-1.5 block w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm font-normal" /></label>
      <button disabled={busy} className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-400 disabled:opacity-60">{busy && <Loader2 className="h-4 w-4 animate-spin" />}Publish new rate</button>
    </form><div className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900"><div className="border-b border-slate-800 px-4 py-4 font-semibold">Rate history</div><div className="overflow-x-auto"><table className="w-full min-w-[650px] text-left text-sm"><thead className="bg-slate-900 text-xs uppercase tracking-wide text-slate-500"><tr><th className="px-4 py-3">Tier</th><th className="px-4 py-3">Rate / min</th><th className="px-4 py-3">Minimum recharge</th><th className="px-4 py-3">Effective</th><th className="px-4 py-3">Status</th></tr></thead><tbody className="divide-y divide-slate-800">{rules.map((rule) => <tr key={rule.id}><td className="px-4 py-3 font-semibold capitalize">{rule.tier}</td><td className="px-4 py-3 font-mono">{inr(rule.rate_per_minute)}</td><td className="px-4 py-3 font-mono">{inr(rule.minimum_recharge)}</td><td className="px-4 py-3 text-xs text-slate-400">{new Date(rule.effective_from).toLocaleString()}</td><td className="px-4 py-3">{rule.effective_to ? <span className="text-xs text-slate-500">Ended {new Date(rule.effective_to).toLocaleDateString()}</span> : <span className="rounded-full bg-emerald-950 px-2 py-1 text-[11px] font-semibold text-emerald-300">Current</span>}</td></tr>)}</tbody></table></div>{rules.length === 0 && <p className="p-8 text-sm text-slate-500">No pricing rules are recorded.</p>}</div></div>
  </section></main>;
}
