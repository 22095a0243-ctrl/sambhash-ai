"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { MailPlus, Shield, Trash2 } from "lucide-react";

type StaffRow = { id: string; name: string | null; email: string | null; platformRole: "SUPPORT" | "ADMIN" | "SUPERADMIN"; createdAt: string; adminControl: { isDisabled: boolean } | null };

export default function AdminTeamWorkspace() {
  const router = useRouter();
  const [users, setUsers] = useState<StaffRow[]>([]);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"SUPPORT" | "ADMIN">("ADMIN");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function load() {
    const response = await fetch("/api/admin/team", { cache: "no-store" });
    if (!response.ok) return;
    const data = await response.json() as { users: StaffRow[] };
    setUsers(data.users);
  }
  useEffect(() => { const timer = window.setTimeout(() => { void load(); }, 0); return () => window.clearTimeout(timer); }, []);

  async function invite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(null); setNotice(null); setBusy(true);
    try {
      const response = await fetch("/api/admin/team", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, role }) });
      const data = await response.json() as { error?: string };
      if (!response.ok) throw new Error(data.error || "Invite could not be sent.");
      setEmail(""); setNotice("One-time invitation email sent. The link expires in 24 hours.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Invite failed."); }
    finally { setBusy(false); }
  }

  async function remove(user: StaffRow) {
    if (!window.confirm(`Remove staff access for ${user.email || user.name}?`)) return;
    setError(null); setNotice(null); setBusy(true);
    try {
      const response = await fetch(`/api/admin/team/${user.id}`, { method: "DELETE" });
      const data = await response.json() as { error?: string };
      if (!response.ok) throw new Error(data.error || "Staff account could not be removed.");
      setNotice("Staff access removed and sessions revoked.");
      await load(); router.refresh();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Removal failed."); }
    finally { setBusy(false); }
  }

  return <>
    {error && <p role="alert" className="mt-4 rounded-lg border border-rose-900 bg-rose-950/40 p-3 text-sm text-rose-200">{error}</p>}{notice && <p role="status" className="mt-4 rounded-lg border border-emerald-900 bg-emerald-950/40 p-3 text-sm text-emerald-200">{notice}</p>}
    <div className="mt-6 grid gap-5 xl:grid-cols-[minmax(280px,0.75fr)_minmax(0,1.25fr)]">
      <form onSubmit={invite} className="h-fit rounded-2xl border border-slate-800 bg-slate-900 p-5"><div className="flex items-center gap-2"><MailPlus className="h-5 w-5 text-indigo-300" /><h2 className="font-semibold">Invite staff</h2></div><p className="mt-2 text-xs leading-5 text-slate-400">Invitations create new staff accounts only. Customers cannot be promoted through this form.</p><label className="mt-4 block text-xs font-semibold text-slate-300">Work email<input type="email" required maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm font-normal" /></label><label className="mt-4 block text-xs font-semibold text-slate-300">Role<select value={role} onChange={(event) => setRole(event.target.value as "SUPPORT" | "ADMIN")} className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm font-normal"><option value="ADMIN">ADMIN</option><option value="SUPPORT">SUPPORT</option></select></label><button disabled={busy} className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-500 px-4 py-2.5 text-sm font-semibold disabled:opacity-60"><MailPlus className="h-4 w-4" />Send 24-hour invite</button></form>
      <section className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900"><div className="border-b border-slate-800 p-4"><h2 className="font-semibold">Platform staff</h2><p className="mt-1 text-xs text-slate-500">{users.length} staff accounts · {users.filter((user) => user.platformRole === "SUPERADMIN").length} SUPERADMIN</p></div>{users.length === 0 ? <p className="p-8 text-center text-sm text-slate-500">No staff accounts yet.</p> : <div className="divide-y divide-slate-800">{users.map((user) => <div key={user.id} className="flex flex-wrap items-center justify-between gap-3 p-4"><div className="flex items-center gap-3"><span className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-800"><Shield className="h-4 w-4 text-indigo-300" /></span><div><p className="text-sm font-semibold">{user.name || user.email}</p><p className="text-xs text-slate-500">{user.email} · {user.platformRole}{user.adminControl?.isDisabled ? " · Disabled" : ""}</p></div></div><div className="flex items-center gap-3"><span className="text-[10px] text-slate-500">Email and password</span><button disabled={busy || user.platformRole === "SUPERADMIN" && users.filter((item) => item.platformRole === "SUPERADMIN").length <= 1} onClick={() => void remove(user)} className="inline-flex items-center gap-1 rounded-lg border border-slate-700 px-2.5 py-1.5 text-[11px] font-semibold text-slate-300 hover:border-rose-800 hover:text-rose-200 disabled:opacity-40"><Trash2 className="h-3.5 w-3.5" />Remove</button></div></div>)}</div>}</section>
    </div>
  </>;
}
