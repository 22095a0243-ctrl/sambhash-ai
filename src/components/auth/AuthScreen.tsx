"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { signIn } from "next-auth/react";
import { AudioLines, LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";

export function AuthScreen({ mode }: { mode: "signin" | "signup" }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const isSignup = mode === "signup";

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const data = new FormData(event.currentTarget);
    const email = String(data.get("email") ?? "").trim().toLowerCase();
    const password = String(data.get("password") ?? "");

    if (isSignup) {
      const response = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: data.get("name"),
          workspaceName: data.get("workspaceName"),
          email,
          password,
        }),
      });
      if (!response.ok) {
        const body: unknown = await response.json().catch(() => null);
        setError(typeof body === "object" && body !== null && "error" in body && typeof body.error === "string" ? body.error : "Could not create your account.");
        setBusy(false);
        return;
      }
    }

    const result = await signIn("credentials", { email, password, redirect: false, redirectTo: "/workspace" });
    if (result?.error) {
      setError(isSignup ? "Account created, but sign-in failed. Please sign in." : "We couldn't sign you in with those details.");
      setBusy(false);
      if (isSignup) router.push("/auth/signin");
      return;
    }
    router.push("/workspace");
    router.refresh();
  }

  async function googleSignIn() {
    setBusy(true);
    await signIn("google", { redirectTo: "/workspace" });
  }

  return <main className="grid min-h-screen bg-white lg:grid-cols-[1fr_0.9fr]">
    <section className="flex items-center justify-center px-5 py-12 sm:px-10"><div className="w-full max-w-[420px]">
      <Link href="/" className="inline-flex items-center gap-2 text-sm font-bold"><span className="grid h-9 w-9 place-items-center rounded-xl bg-indigo-600 text-white"><AudioLines className="h-5 w-5"/></span>Sambhash AI</Link>
      <h1 className="mt-10 text-2xl font-bold tracking-tight text-slate-950">{isSignup ? "Create your workspace" : "Welcome back"}</h1><p className="mt-2 text-sm text-slate-500">{isSignup ? "Start managing leads and AI conversations in one place." : "Sign in to continue to your workspace."}</p>
      <Button type="button" variant="outline" className="mt-7 w-full" disabled={busy} onClick={googleSignIn}><span className="text-base font-bold text-slate-700">G</span>Continue with Google</Button>
      <div className="my-6 flex items-center gap-3 text-[11px] text-slate-400"><span className="h-px flex-1 bg-slate-200"/>OR CONTINUE WITH EMAIL<span className="h-px flex-1 bg-slate-200"/></div>
      <form onSubmit={submit} className="space-y-4">
        {isSignup && <><label className="block text-xs font-semibold text-slate-700">Your name<input required name="name" autoComplete="name" maxLength={80} className="mt-1.5 block h-10 w-full rounded-lg border border-slate-200 px-3 text-sm font-normal outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100" placeholder="Aman Verma"/></label><label className="block text-xs font-semibold text-slate-700">Business name<input required name="workspaceName" maxLength={80} minLength={2} className="mt-1.5 block h-10 w-full rounded-lg border border-slate-200 px-3 text-sm font-normal outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100" placeholder="Acme Realty"/></label></>}
        <label className="block text-xs font-semibold text-slate-700">Email address<input required name="email" type="email" autoComplete="email" maxLength={254} className="mt-1.5 block h-10 w-full rounded-lg border border-slate-200 px-3 text-sm font-normal outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100" placeholder="you@company.com"/></label>
        <label className="block text-xs font-semibold text-slate-700">Password<input required name="password" type="password" autoComplete={isSignup ? "new-password" : "current-password"} minLength={isSignup ? 10 : 1} maxLength={128} className="mt-1.5 block h-10 w-full rounded-lg border border-slate-200 px-3 text-sm font-normal outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100" placeholder={isSignup ? "At least 10 characters" : "Enter your password"}/></label>
        {error && <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">{error}</p>}
        <Button type="submit" className="w-full" disabled={busy}>{busy && <LoaderCircle className="h-4 w-4 animate-spin"/>}{isSignup ? "Create account" : "Sign in"}</Button>
      </form>
      <p className="mt-6 text-center text-xs text-slate-500">{isSignup ? "Already have an account?" : "New to Sambhash AI?"} <Link href={isSignup ? "/auth/signin" : "/auth/signup"} className="font-semibold text-indigo-600 hover:text-indigo-800">{isSignup ? "Sign in" : "Create an account"}</Link></p>
      <p className="mt-10 text-center text-[11px] leading-5 text-slate-400">By continuing, you agree to our workspace terms and privacy policy.</p>
    </div></section>
    <aside className="relative hidden overflow-hidden bg-slate-950 p-12 text-white lg:flex lg:flex-col lg:justify-between"><div className="absolute inset-0 bg-[radial-gradient(circle_at_70%_20%,rgba(99,102,241,0.35),transparent_42%),radial-gradient(circle_at_20%_85%,rgba(79,70,229,0.23),transparent_40%)]"/><div className="relative"><span className="rounded-full border border-white/15 bg-white/5 px-3 py-1.5 text-[11px] font-medium text-indigo-100">AI calling workspace</span><h2 className="mt-8 max-w-xl text-4xl font-semibold leading-tight tracking-tight">Keep every lead moving with conversations that scale.</h2><p className="mt-4 max-w-lg text-sm leading-6 text-slate-300">One workspace for leads, campaigns, voice agents, and the conversations that turn interest into action.</p></div><div className="relative rounded-2xl border border-white/10 bg-white/[0.06] p-5 backdrop-blur"><div className="flex items-center justify-between"><span className="text-sm font-semibold">Lead follow-up</span><span className="rounded-full bg-emerald-400/15 px-2 py-1 text-[10px] font-semibold text-emerald-300">In progress</span></div><div className="mt-5 flex items-center gap-3"><span className="grid h-10 w-10 place-items-center rounded-full bg-indigo-400/20 text-sm font-bold">AV</span><div><p className="text-sm font-medium">Aman Verma</p><p className="mt-0.5 text-xs text-slate-400">Interested in a site visit · Hindi</p></div><span className="ml-auto flex items-center gap-1 text-xs text-indigo-200"><AudioLines className="h-4 w-4"/>AI agent</span></div><div className="mt-5 h-1.5 rounded-full bg-white/10"><div className="h-full w-2/3 rounded-full bg-indigo-400"/></div></div><p className="relative text-[11px] text-slate-500">Sambhash AI · Business conversations, organized.</p></aside>
  </main>;
}
