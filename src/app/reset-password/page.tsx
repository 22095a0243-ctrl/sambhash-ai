"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, CheckCircle2, Loader2, Lock, PhoneCall } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

export default function ResetPasswordPage() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    const resetToken = new URLSearchParams(window.location.search).get("token");
    if (password.length < (resetToken ? 12 : 8)) return setError(`Use at least ${resetToken ? 12 : 8} characters for your password.`);
    if (password !== confirmPassword) return setError("Passwords do not match.");
    if (resetToken) {
      setLoading(true);
      try {
        const response = await fetch("/api/admin/auth/password-reset/complete", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token: resetToken, password }) });
        if (!response.ok) throw new Error("Reset link expired");
        router.replace("/login");
        router.refresh();
      } catch {
        setError("This reset link may have expired. Request a new one and try again.");
      } finally { setLoading(false); }
      return;
    }
    const supabase = createClient();
    if (!supabase) return setError("Password reset is unavailable until Supabase is configured.");
    setLoading(true);
    try {
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) throw updateError;
      await supabase.auth.signOut({ scope: "global" });
      router.replace("/login");
      router.refresh();
    } catch {
      setError("This reset link may have expired. Request a new one and try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="min-h-screen bg-[#FAFAFC] flex flex-col justify-center px-4 py-10">
      <div className="mx-auto w-full max-w-md">
        <Link href="/" className="inline-flex items-center gap-2 text-xs font-medium text-slate-500 hover:text-slate-900 mb-6"><ArrowLeft className="h-3.5 w-3.5" /> Back to Sambhash AI Homepage</Link>
        <section className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm">
          <div className="mb-5 flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600 text-white"><PhoneCall className="h-5 w-5" /></div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Choose a new password</h1>
          <p className="mt-2 text-sm text-slate-600">Use at least 8 characters. After saving, you’ll sign in again with the new password.</p>
          {error && <p role="alert" className="mt-4 rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
          <form onSubmit={submit} className="mt-6 space-y-4">
            <div>
              <label htmlFor="password" className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-700">New password</label>
              <div className="relative"><Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><input id="password" type="password" autoComplete="new-password" minLength={8} required value={password} onChange={(e) => setPassword(e.target.value)} className="w-full rounded-lg border border-slate-200 py-2.5 pl-9 pr-3 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500" /></div>
            </div>
            <div>
              <label htmlFor="confirm-password" className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-700">Confirm new password</label>
              <div className="relative"><CheckCircle2 className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><input id="confirm-password" type="password" autoComplete="new-password" minLength={8} required value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} className="w-full rounded-lg border border-slate-200 py-2.5 pl-9 pr-3 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500" /></div>
            </div>
            <button disabled={loading} className="flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60">{loading && <Loader2 className="h-4 w-4 animate-spin" />}{loading ? "Saving password..." : "Save new password"}</button>
          </form>
          <p className="mt-5 text-center text-sm text-slate-500"><Link href="/forgot-password" className="font-semibold text-indigo-600 hover:text-indigo-700">Request another reset link</Link></p>
        </section>
      </div>
    </main>
  );
}
