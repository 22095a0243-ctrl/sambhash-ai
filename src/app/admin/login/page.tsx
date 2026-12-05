"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Loader2, Mail, ShieldCheck } from "lucide-react";

type Step = "email" | "code";

export default function AdminLoginPage() {
  const router = useRouter();
  const [step, setStep] = useState<Step>("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function requestCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setMessage(null);
    setBusy(true);
    try {
      const response = await fetch("/api/admin/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      if (!response.ok) throw new Error("Could not request a sign-in code. Try again shortly.");
      const result = await response.json() as { message?: string };
      setMessage(result.message || "If an admin account exists for that email, a sign-in code has been sent.");
      setStep("code");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not request a sign-in code.");
    } finally { setBusy(false); }
  }

  async function verifyCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const response = await fetch("/api/admin/auth/otp/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, code }),
      });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error || "That code is invalid or expired. Request a new code and try again.");
      router.replace("/admin/dashboard");
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "That code is invalid or expired.");
    } finally { setBusy(false); }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-950 px-4 py-10 text-white">
      <div className="w-full max-w-md">
        <Link href="/" className="mb-6 inline-flex items-center gap-2 text-xs font-medium text-slate-400 hover:text-white"><ArrowLeft className="h-3.5 w-3.5" /> Public website</Link>
        <section className="rounded-2xl border border-slate-800 bg-slate-900 p-6 shadow-xl sm:p-8">
          <div className="mb-5 flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-500"><ShieldCheck className="h-5 w-5" /></div>
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-indigo-300">Private staff access</p>
          <h1 className="mt-2 text-2xl font-bold tracking-tight">{step === "email" ? "Admin sign in" : "Check your email"}</h1>
          <p className="mt-2 text-sm text-slate-400">{step === "email" ? "Enter your authorized admin email. We’ll send a one-time sign-in code." : `Enter the 6-digit code sent to ${email}. It expires in 10 minutes.`}</p>
          {message && <p role="status" className="mt-5 rounded-lg border border-indigo-900 bg-indigo-950/50 p-3 text-sm text-indigo-200">{message}</p>}
          {error && <p role="alert" className="mt-5 rounded-lg border border-rose-900 bg-rose-950/70 p-3 text-sm text-rose-200">{error}</p>}

          {step === "email" ? <form onSubmit={requestCode} className="mt-6 space-y-4">
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300">Admin email<input type="email" autoComplete="email" autoFocus required maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm normal-case tracking-normal text-white outline-none focus:border-indigo-400" /></label>
            <button disabled={busy} className="flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-500 px-4 py-2.5 text-sm font-semibold hover:bg-indigo-400 disabled:opacity-60">{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Mail className="h-4 w-4" />}{busy ? "Sending code…" : "Email me a sign-in code"}</button>
          </form> : <form onSubmit={verifyCode} className="mt-6 space-y-4">
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300">6-digit email code<input type="text" inputMode="numeric" autoComplete="one-time-code" autoFocus required pattern="[0-9]{6}" maxLength={6} value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))} className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-3 text-center font-mono text-2xl tracking-[0.5em] text-white outline-none focus:border-indigo-400" /></label>
            <button disabled={busy || code.length !== 6} className="flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-500 px-4 py-2.5 text-sm font-semibold hover:bg-indigo-400 disabled:opacity-60">{busy && <Loader2 className="h-4 w-4 animate-spin" />}{busy ? "Verifying…" : "Verify and sign in"}</button>
            <div className="flex justify-between text-xs"><button type="button" onClick={() => { setStep("email"); setCode(""); setMessage(null); setError(null); }} className="text-slate-400 hover:text-white">Use another email</button><button type="button" disabled={busy} onClick={() => { setStep("email"); setCode(""); setMessage(null); }} className="text-indigo-300 hover:text-indigo-200">Send a new code</button></div>
          </form>}
          <p className="mt-6 border-t border-slate-800 pt-4 text-xs leading-5 text-slate-500">Admin access is limited to invited staff and seeded platform administrators. Codes expire after 10 minutes and can only be used once.</p>
        </section>
      </div>
    </main>
  );
}
