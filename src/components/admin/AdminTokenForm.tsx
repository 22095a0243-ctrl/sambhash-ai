"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { KeyRound, Loader2 } from "lucide-react";

export default function AdminTokenForm({ mode, token }: { mode: "invite" | "reset"; token: string }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(null); setBusy(true);
    try {
      const endpoint = mode === "invite" ? "/api/admin/auth/invite/accept" : "/api/admin/auth/password-reset/complete";
      const body = mode === "invite" ? { token, name, password } : { token, password };
      const response = await fetch(endpoint, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error || "This link is invalid or expired.");
      setDone(true);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "This link is invalid or expired."); }
    finally { setBusy(false); }
  }
  return <main className="flex min-h-screen items-center justify-center bg-slate-950 px-4 py-10 text-white"><section className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-6 sm:p-8"><span className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-500"><KeyRound className="h-5 w-5" /></span><p className="mt-5 text-xs font-bold uppercase tracking-[0.18em] text-indigo-300">Admin account security</p><h1 className="mt-2 text-2xl font-bold">{mode === "invite" ? "Accept staff invitation" : "Reset admin password"}</h1>{done ? <div className="mt-5"><p role="status" className="rounded-xl border border-emerald-900 bg-emerald-950/40 p-4 text-sm text-emerald-200">{mode === "invite" ? "Staff account created. Sign in with your email and password." : "Password changed and previous admin sessions were revoked."}</p><button onClick={() => router.replace("/admin/login")} className="mt-4 w-full rounded-lg bg-indigo-500 px-4 py-2.5 text-sm font-semibold">Go to admin login</button></div> : <form onSubmit={submit} className="mt-5 space-y-4">{mode === "invite" && <label className="block text-xs font-semibold text-slate-300">Your name<input required minLength={2} maxLength={80} value={name} onChange={(event) => setName(event.target.value)} className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm font-normal" /></label>}<label className="block text-xs font-semibold text-slate-300">{mode === "invite" ? "Create password" : "New password"}<input type="password" autoComplete="new-password" required minLength={12} maxLength={128} value={password} onChange={(event) => setPassword(event.target.value)} className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm font-normal" /><span className="mt-1 block text-[11px] font-normal text-slate-500">Use at least 12 characters.</span></label>{error && <p role="alert" className="rounded-lg border border-rose-900 bg-rose-950/40 p-3 text-sm text-rose-200">{error}</p>}<button disabled={busy} className="flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-500 px-4 py-2.5 text-sm font-semibold disabled:opacity-60">{busy && <Loader2 className="h-4 w-4 animate-spin" />}{busy ? "Saving..." : mode === "invite" ? "Accept invitation" : "Reset password"}</button></form>}<Link href="/admin/login" className="mt-5 block text-center text-xs text-slate-500 hover:text-slate-300">Back to admin login</Link></section></main>;
}
