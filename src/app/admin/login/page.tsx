"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Loader2, ShieldCheck } from "lucide-react";

export default function AdminLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/admin/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim().toLowerCase(), password }),
      });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error || "Invalid email or password");
      router.replace("/admin/dashboard");
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to sign in. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-950 px-4 py-10 text-white">
      <div className="w-full max-w-md">
        <section className="rounded-2xl border border-slate-800 bg-slate-900 p-6 shadow-xl sm:p-8">
          <div className="mb-5 flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-500"><ShieldCheck className="h-5 w-5" /></div>
          <h1 className="text-2xl font-bold tracking-tight">Admin sign in</h1>
          <p className="mt-2 text-sm text-slate-400">Sign in with your platform staff account.</p>
          {error && <p role="alert" className="mt-5 rounded-lg border border-rose-900 bg-rose-950/70 p-3 text-sm text-rose-200">{error}</p>}
          <form onSubmit={submit} className="mt-6 space-y-4">
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300">Email<input type="email" autoComplete="username" autoFocus required maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm normal-case tracking-normal text-white outline-none focus:border-indigo-400" /></label>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300">Password<input type="password" autoComplete="current-password" required maxLength={128} value={password} onChange={(event) => setPassword(event.target.value)} className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm normal-case tracking-normal text-white outline-none focus:border-indigo-400" /></label>
            <button disabled={busy} className="flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-500 px-4 py-2.5 text-sm font-semibold hover:bg-indigo-400 disabled:opacity-60">{busy && <Loader2 className="h-4 w-4 animate-spin" />}{busy ? "Signing in…" : "Sign in"}</button>
          </form>
          <Link href="/admin/reset/request" className="mt-4 block text-center text-xs text-indigo-300 hover:text-indigo-200">Forgot password?</Link>
          <Link href="/" className="mt-6 block text-center text-xs text-slate-500 hover:text-slate-300"><ArrowLeft className="mr-1 inline h-3 w-3" /> Back to website</Link>
        </section>
      </div>
    </main>
  );
}
