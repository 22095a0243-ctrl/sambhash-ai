"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { Mail } from "lucide-react";

export default function AdminResetRequestPage() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(null);
    try {
      const response = await fetch("/api/admin/auth/password-reset/request", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email }) });
      const data = await response.json() as { message?: string };
      if (!response.ok) throw new Error("Unable to process the request.");
      setSent(true);
      setError(data.message || null);
    } catch { setError("Unable to process the request. Try again later."); }
    finally { setBusy(false); }
  }
  return <main className="flex min-h-screen items-center justify-center bg-slate-950 px-4 py-10 text-white"><section className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-6 sm:p-8"><span className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-500"><Mail className="h-5 w-5" /></span><h1 className="mt-5 text-2xl font-bold">Reset admin password</h1><p className="mt-2 text-sm text-slate-400">Enter the staff email. If eligible, a one-time link will be sent.</p>{sent ? <p role="status" className="mt-5 rounded-lg border border-emerald-900 bg-emerald-950/40 p-3 text-sm text-emerald-200">{error}</p> : <form onSubmit={submit} className="mt-5 space-y-4"><input type="email" required maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} placeholder="staff@example.com" className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm" />{error && <p role="alert" className="text-sm text-rose-300">{error}</p>}<button disabled={busy} className="w-full rounded-lg bg-indigo-500 px-4 py-2.5 text-sm font-semibold disabled:opacity-60">{busy ? "Sending..." : "Send reset link"}</button></form>}<Link href="/admin/login" className="mt-5 block text-center text-xs text-slate-500 hover:text-white">Back to admin login</Link></section></main>;
}
