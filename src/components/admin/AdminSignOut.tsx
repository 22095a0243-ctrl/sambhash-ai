"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { LogOut, MonitorCog } from "lucide-react";

export default function AdminSignOut() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  async function signOut(everywhere: boolean) {
    setBusy(true);
    await fetch(`/api/admin/auth/${everywhere ? "logout-everywhere" : "logout"}`, { method: "POST" });
    router.replace("/admin/login");
    router.refresh();
  }
  return <div className="flex items-center gap-2">
    <button disabled={busy} onClick={() => void signOut(true)} className="hidden items-center gap-2 rounded-lg border border-slate-700 px-3 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800 sm:flex"><MonitorCog className="h-3.5 w-3.5" />Log out everywhere</button>
    <button disabled={busy} onClick={() => void signOut(false)} className="inline-flex items-center gap-2 rounded-lg bg-slate-800 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-700"><LogOut className="h-3.5 w-3.5" />{busy ? "Signing out..." : "Log out"}</button>
  </div>;
}
