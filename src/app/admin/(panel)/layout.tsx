import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { requireAdminPage } from "@/lib/admin/server";
import AdminSidebar from "@/components/admin/AdminSidebar";
import AdminSignOut from "@/components/admin/AdminSignOut";

export const dynamic = "force-dynamic";

export default async function AdminPanelLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const admin = await requireAdminPage();
  return <div className="min-h-screen bg-slate-950 text-slate-100">
    <header className="sticky top-0 z-30 border-b border-slate-800 bg-slate-950/95 backdrop-blur">
      <div className="mx-auto flex max-w-[1600px] items-center justify-between gap-4 px-4 py-3 sm:px-6">
        <Link href="/admin/dashboard" className="flex items-center gap-3"><span className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-500"><ShieldCheck className="h-5 w-5" /></span><span><span className="block text-sm font-bold">Sambhash AI</span><span className="block text-[10px] uppercase tracking-[0.2em] text-slate-500">Platform operations</span></span><span className="rounded-full border border-indigo-400/30 bg-indigo-400/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-indigo-200">Admin · {admin.role}</span></Link>
        <AdminSignOut />
      </div>
    </header>
    <div className="mx-auto grid max-w-[1600px] gap-6 px-4 py-5 sm:px-6 lg:grid-cols-[220px_minmax(0,1fr)]">
      <aside className="h-fit rounded-2xl border border-slate-800 bg-slate-900/70 p-3 lg:sticky lg:top-[76px]"><p className="mb-3 px-3 pt-2 text-[10px] font-bold uppercase tracking-[0.2em] text-slate-500">Staff console</p><AdminSidebar role={admin.role} /><div className="mt-5 rounded-xl border border-slate-800 bg-slate-950 p-3 text-[11px] leading-5 text-slate-500">Privileged changes are recorded in the append-only admin audit log.</div></aside>
      <main className="min-w-0 py-1">{children}</main>
    </div>
  </div>;
}
