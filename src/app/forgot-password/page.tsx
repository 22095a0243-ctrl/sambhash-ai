"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, Loader2, Mail, PhoneCall } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage(null);
    setError(null);
    const supabase = createClient();
    if (!supabase) {
      setError("Password recovery is unavailable until Supabase is configured.");
      return;
    }
    setLoading(true);
    try {
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: `${window.location.origin}/auth/callback?next=/reset-password`,
      });
      if (resetError) throw resetError;
      setMessage("If an account matches that address, a password reset link is on its way.");
    } catch {
      setError("We could not send a reset link right now. Please try again shortly.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="min-h-screen bg-[#FAFAFC] flex flex-col justify-center px-4 py-10">
      <div className="mx-auto w-full max-w-md">
        <Link href="/" className="inline-flex items-center gap-2 text-xs font-medium text-slate-500 hover:text-slate-900 mb-6">
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Sambhash AI Homepage
        </Link>
        <section className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm">
          <div className="mb-5 flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600 text-white"><PhoneCall className="h-5 w-5" /></div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Reset your password</h1>
          <p className="mt-2 text-sm text-slate-600">We’ll email a secure link to the address on your account.</p>
          {!isSupabaseConfigured() && <p className="mt-4 rounded-lg bg-amber-50 p-3 text-xs text-amber-800">Supabase is not configured yet.</p>}
          {error && <p role="alert" className="mt-4 rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
          {message && <p role="status" className="mt-4 flex gap-2 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800"><CheckCircle2 className="h-4 w-4 shrink-0" />{message}</p>}
          <form onSubmit={submit} className="mt-6 space-y-4">
            <label htmlFor="email" className="block text-xs font-semibold uppercase tracking-wider text-slate-700">Email address</label>
            <div className="relative">
              <Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input id="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="w-full rounded-lg border border-slate-200 py-2.5 pl-9 pr-3 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500" placeholder="name@company.com" />
            </div>
            <button disabled={loading} className="flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60">
              {loading && <Loader2 className="h-4 w-4 animate-spin" />}{loading ? "Sending link..." : "Send reset link"}
            </button>
          </form>
          <p className="mt-5 text-center text-sm text-slate-500">Remembered it? <Link href="/login" className="font-semibold text-indigo-600 hover:text-indigo-700">Sign in</Link></p>
        </section>
      </div>
    </main>
  );
}
