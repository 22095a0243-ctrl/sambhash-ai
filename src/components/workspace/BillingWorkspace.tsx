"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, CreditCard, FileText, LoaderCircle, ShieldCheck, Wallet } from "lucide-react";

export type PaymentRow = { id: string; amountPaise: number; credits: number; currency: string; status: string; createdAt: string; providerPaymentId: string | null };
type CheckoutCreated = { orderId: string; amount: number; currency: string; keyId: string; paymentOrderId: string; basePaise: number; gstPaise: number; workspaceName: string; error?: string };
type CheckoutResponse = { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string };
type CheckoutOptions = { key: string; amount: number; currency: string; name: string; description: string; order_id: string; handler: (response: CheckoutResponse) => void | Promise<void>; modal: { ondismiss: () => void }; theme: { color: string } };

declare global { interface Window { Razorpay?: new (options: CheckoutOptions) => { open: () => void }; } }

const presets = [500, 1000, 2500, 5000];
const money = (rupees: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(rupees);

async function loadCheckout(): Promise<boolean> {
  if (window.Razorpay) return true;
  const existing = document.querySelector<HTMLScriptElement>('script[src="https://checkout.razorpay.com/v1/checkout.js"]');
  if (existing) return new Promise((resolve) => { existing.addEventListener("load", () => resolve(Boolean(window.Razorpay)), { once: true }); existing.addEventListener("error", () => resolve(false), { once: true }); });
  return new Promise((resolve) => {
    const script = document.createElement("script"); script.src = "https://checkout.razorpay.com/v1/checkout.js"; script.async = true;
    script.onload = () => resolve(Boolean(window.Razorpay)); script.onerror = () => resolve(false); document.body.appendChild(script);
  });
}

export default function BillingWorkspace({ balance, paymentOrders, razorpayKeyId }: { balance: number; paymentOrders: PaymentRow[]; razorpayKeyId: string }) {
  const router = useRouter();
  const [amount, setAmount] = useState("1000");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const baseAmount = Number(amount) || 0;
  const gst = Math.round(baseAmount * 18) / 100;

  async function buyCredits(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault(); setError(""); setNotice(""); setBusy(true);
    try {
      const parsedAmount = Number(amount);
      if (!Number.isFinite(parsedAmount) || parsedAmount < 100 || parsedAmount > 1_000_000) throw new Error("Choose an amount between ₹100 and ₹10,00,000.");
      const loaded = await loadCheckout();
      if (!loaded || !window.Razorpay) throw new Error("Razorpay Checkout could not be loaded. Check your connection and try again.");
      const response = await fetch("/api/billing/create-order", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ amount: parsedAmount }) });
      const created = await response.json() as CheckoutCreated;
      if (!response.ok) throw new Error(created.error ?? "Could not start the payment.");
      const checkout = new window.Razorpay({
        key: razorpayKeyId || created.keyId,
        amount: created.amount,
        currency: created.currency,
        name: created.workspaceName,
        description: `${money(created.basePaise / 100)} in workspace credits + GST`,
        order_id: created.orderId,
        theme: { color: "#4f46e5" },
        modal: { ondismiss: () => setBusy(false) },
        handler: async (checkoutResponse) => {
          try {
            const verifiedResponse = await fetch("/api/billing/verify", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(checkoutResponse) });
            const verified = await verifiedResponse.json() as { message?: string; error?: string };
            if (!verifiedResponse.ok) throw new Error(verified.error ?? "Could not verify the checkout response.");
            setNotice(verified.message ?? "Payment response verified. Credits will be added after payment confirmation.");
            router.refresh();
          } catch (reason) { setError(reason instanceof Error ? reason.message : "Payment verification failed."); }
          finally { setBusy(false); }
        },
      });
      checkout.open(); setBusy(false);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not start the payment."); setBusy(false);
    }
  }

  return <>
    <header><p className="text-xs font-semibold uppercase tracking-[0.14em] text-indigo-600">Workspace billing</p><h1 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">Credits & payments</h1><p className="mt-1 text-sm text-slate-500">Top up your calling balance securely with Razorpay.</p></header>
    <div className="mt-6 grid gap-5 xl:grid-cols-[0.88fr_1.4fr]">
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"><div className="flex items-center gap-2 text-sm font-medium text-slate-500"><Wallet className="h-4 w-4 text-indigo-600" />Available balance</div><p className="mt-3 text-3xl font-bold tracking-tight">{money(balance)}</p><p className="mt-1 text-xs text-slate-500">1 credit = ₹1 before GST. Wallet credits are added after Razorpay confirms payment.</p><div className="mt-5 flex items-start gap-2 rounded-xl bg-emerald-50 p-3 text-xs leading-5 text-emerald-800"><ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />Payments are verified by a signed server webhook. GST is charged at 18%.</div></section>
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"><div className="flex items-center justify-between gap-2"><div><h2 className="font-semibold">Choose a credit pack</h2><p className="mt-1 text-xs text-slate-500">Select a preset or enter a custom amount. Minimum ₹100.</p></div><CreditCard className="h-5 w-5 text-indigo-600" /></div><div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">{presets.map((preset) => <button key={preset} onClick={() => setAmount(String(preset))} className={`rounded-xl border px-3 py-3 text-sm font-semibold transition ${Number(amount) === preset ? "border-indigo-500 bg-indigo-50 text-indigo-700" : "border-slate-200 text-slate-700 hover:border-indigo-200"}`}>{money(preset)}<span className="mt-1 block text-[10px] font-normal text-slate-400">credits</span></button>)}</div>
        <form onSubmit={buyCredits} className="mt-5"><label className="block text-xs font-semibold text-slate-600">Custom amount (INR)<div className="mt-1.5 flex h-11 items-center rounded-xl border border-slate-200 px-3"><span className="text-sm text-slate-400">₹</span><input type="number" min="100" max="1000000" step="0.01" value={amount} onChange={(event) => setAmount(event.target.value)} className="w-full bg-transparent px-2 text-sm font-semibold outline-none" /></div></label><div className="mt-4 space-y-2 rounded-xl bg-slate-50 p-3 text-xs"><div className="flex justify-between text-slate-600"><span>Credits</span><span>{money(baseAmount)}</span></div><div className="flex justify-between text-slate-600"><span>GST (18%)</span><span>{money(gst)}</span></div><div className="flex justify-between border-t border-slate-200 pt-2 font-bold text-slate-900"><span>Amount to pay</span><span>{money(baseAmount + gst)}</span></div></div>{error && <p role="alert" className="mt-3 text-xs text-rose-700">{error}</p>}{notice && <p role="status" className="mt-3 rounded-lg bg-emerald-50 p-3 text-xs leading-5 text-emerald-800">{notice}</p>}<button type="submit" disabled={busy || !razorpayKeyId} className="mt-4 inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 text-sm font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50">{busy ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <CreditCard className="h-4 w-4" />}{busy ? "Preparing secure checkout…" : razorpayKeyId ? `Continue to payment · ${money(baseAmount + gst)}` : "Razorpay test key not configured"}</button><p className="mt-2 text-center text-[10px] text-slate-400">Razorpay Checkout · Test mode</p></form>
      </section>
    </div>
    <section className="mt-6 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"><div className="flex items-center justify-between border-b border-slate-100 px-5 py-4"><div><h2 className="font-semibold">Payment history</h2><p className="mt-1 text-xs text-slate-500">Orders and invoices from this workspace</p></div><FileText className="h-4 w-4 text-slate-400" /></div>{paymentOrders.length ? <div className="overflow-x-auto"><table className="w-full min-w-[720px] text-left text-sm"><thead className="bg-slate-50 text-[10px] uppercase tracking-wide text-slate-500"><tr><th className="px-5 py-3">Date</th><th className="px-5 py-3">Credits</th><th className="px-5 py-3">Paid (incl. GST)</th><th className="px-5 py-3">Status</th><th className="px-5 py-3">Payment ID</th><th className="px-5 py-3">Invoice</th></tr></thead><tbody className="divide-y divide-slate-100">{paymentOrders.map((order) => <tr key={order.id}><td className="px-5 py-3 text-xs text-slate-500">{new Date(order.createdAt).toLocaleDateString("en-IN")}</td><td className="px-5 py-3 font-medium">{money(order.credits)}</td><td className="px-5 py-3">{money(order.amountPaise / 100)}</td><td className="px-5 py-3"><span className={`rounded-full px-2 py-1 text-[10px] font-semibold ${order.status === "PAID" ? "bg-emerald-50 text-emerald-700" : order.status === "FAILED" ? "bg-rose-50 text-rose-700" : "bg-amber-50 text-amber-800"}`}>{order.status}</span></td><td className="px-5 py-3 font-mono text-[10px] text-slate-500">{order.providerPaymentId || "—"}</td><td className="px-5 py-3"><Link href={`/workspace/billing/invoices/${order.id}`} className="text-xs font-semibold text-indigo-600 hover:text-indigo-800">View receipt</Link></td></tr>)}</tbody></table></div> : <div className="px-5 py-14 text-center"><CheckCircle2 className="mx-auto h-7 w-7 text-slate-300" /><p className="mt-2 text-sm font-semibold">No payments yet</p><p className="mt-1 text-xs text-slate-500">Your top ups will be listed here.</p></div>}</section>
  </>;
}
