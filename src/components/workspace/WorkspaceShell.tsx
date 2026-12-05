"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut } from "next-auth/react";
import {
  AudioLines,
  Bell,
  Blocks,
  Bot,
  ChevronDown,
  CreditCard,
  LayoutDashboard,
  ListTodo,
  Menu,
  MessageSquareText,
  PanelLeftClose,
  PanelLeftOpen,
  Settings2,
  Wallet,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";

const navigation = [
  { label: "Dashboard", href: "/workspace", icon: LayoutDashboard },
  { label: "Leads", href: "/workspace/leads", icon: ListTodo },
  { label: "Campaigns", href: "/workspace/campaigns", icon: AudioLines },
  { label: "Agents", href: "/workspace/agents", icon: Bot },
  { label: "Conversations", href: "/workspace/conversations", icon: MessageSquareText },
  { label: "Integrations", href: "/workspace/integrations", icon: Blocks },
  { label: "Billing", href: "/workspace/billing", icon: CreditCard },
  { label: "Settings", href: "/workspace/settings", icon: Settings2 },
];

type WorkspaceShellProps = {
  children: React.ReactNode;
  workspaceName: string;
  credits: string;
  userName: string;
  email: string;
};

export function WorkspaceShell({ children, workspaceName, credits, userName, email }: WorkspaceShellProps) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <div className="min-h-screen bg-[#f7f8fc] text-slate-900">
      {mobileOpen && <button aria-label="Close navigation" onClick={() => setMobileOpen(false)} className="fixed inset-0 z-30 bg-slate-950/40 lg:hidden" />}
      <aside className={cn(
        "fixed inset-y-0 left-0 z-40 flex flex-col border-r border-slate-200 bg-white transition-[width,transform] duration-200 lg:translate-x-0",
        collapsed ? "w-[76px]" : "w-[252px]",
        mobileOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0",
        "max-lg:!w-[280px]",
      )}>
        <div className="flex h-[68px] items-center gap-3 border-b border-slate-100 px-5">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-indigo-600 text-white"><AudioLines className="h-5 w-5" /></span>
          <span className={cn("min-w-0 flex-1", collapsed && "lg:hidden")}><span className="block truncate text-sm font-bold">Sambhash AI</span><span className="block truncate text-xs text-slate-500">{workspaceName}</span></span>
          <button aria-label="Close navigation" onClick={() => setMobileOpen(false)} className="rounded-md p-1 text-slate-500 hover:bg-slate-100 lg:hidden"><X className="h-4 w-4" /></button>
        </div>
        <nav aria-label="Workspace navigation" className="flex-1 space-y-1 overflow-y-auto px-3 py-5">
          <p className={cn("mb-3 px-3 text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400", collapsed && "lg:hidden")}>Workspace</p>
          {navigation.map(({ label, href, icon: Icon }) => {
            const active = href === "/workspace" ? pathname === href : pathname.startsWith(href);
            return <Link key={href} href={href} title={collapsed ? label : undefined} onClick={() => setMobileOpen(false)} aria-current={active ? "page" : undefined} className={cn("group flex h-10 items-center gap-3 rounded-lg px-3 text-[13px] font-medium transition-colors", active ? "bg-indigo-50 text-indigo-700" : "text-slate-600 hover:bg-slate-50 hover:text-slate-950", collapsed && "lg:justify-center lg:px-0")}>
              <Icon className={cn("h-[17px] w-[17px] shrink-0", active ? "text-indigo-600" : "text-slate-400 group-hover:text-slate-600")} /><span className={cn("truncate", collapsed && "lg:hidden")}>{label}</span>
            </Link>;
          })}
        </nav>
        <div className={cn("border-t border-slate-100 p-3", collapsed && "lg:px-2")}>
          <div className={cn("mb-2 rounded-xl bg-indigo-50/80 p-3", collapsed && "lg:hidden")}><div className="flex items-center gap-2 text-indigo-800"><Wallet className="h-4 w-4" /><span className="text-xs font-semibold">Credits available</span></div><p className="mt-2 text-xl font-bold tracking-tight text-slate-900">{credits}</p><Link href="/workspace/billing" className="mt-2 block text-xs font-semibold text-indigo-700 hover:text-indigo-900">Manage credits →</Link></div>
          <button onClick={() => setCollapsed((value) => !value)} aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"} className="hidden h-9 w-full items-center justify-center gap-2 rounded-lg text-xs font-medium text-slate-500 hover:bg-slate-100 lg:flex">{collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <><PanelLeftClose className="h-4 w-4" />Collapse sidebar</>}</button>
        </div>
      </aside>

      <div className={cn("min-h-screen transition-[padding] duration-200", collapsed ? "lg:pl-[76px]" : "lg:pl-[252px]")}>
        <header className="sticky top-0 z-20 flex h-[68px] items-center justify-between border-b border-slate-200/80 bg-white/90 px-4 backdrop-blur sm:px-7">
          <div className="flex items-center gap-3"><button aria-label="Open navigation" onClick={() => setMobileOpen(true)} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 lg:hidden"><Menu className="h-5 w-5" /></button><div className="hidden text-xs text-slate-400 sm:block">Workspace <span className="px-1.5">/</span><span className="font-semibold text-slate-700">{navigation.find((item) => item.href === pathname)?.label ?? (pathname === "/workspace" ? "Dashboard" : "Workspace")}</span></div><div className="text-xs font-semibold text-slate-700 sm:hidden">{workspaceName}</div></div>
          <div className="flex items-center gap-2 sm:gap-3">
            <div className="hidden items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 sm:flex"><Wallet className="h-4 w-4 text-indigo-600" /><span className="text-xs text-slate-500">Credits</span><span className="text-sm font-bold tabular-nums">{credits}</span></div>
            <Link href="/workspace/billing" className="inline-flex h-8 items-center gap-2 rounded-lg bg-indigo-600 px-3 text-xs font-semibold text-white shadow-sm hover:bg-indigo-700"><span className="text-base leading-none">+</span>Top up</Link>
            <button aria-label="Notifications" className="hidden rounded-lg p-2 text-slate-500 hover:bg-slate-100 sm:block"><Bell className="h-[18px] w-[18px]" /></button>
            <details className="group relative"><summary className="flex cursor-pointer list-none items-center gap-2 rounded-lg p-1.5 hover:bg-slate-50"><span className="grid h-8 w-8 place-items-center rounded-full bg-slate-900 text-xs font-bold text-white">{userName.slice(0, 1).toUpperCase()}</span><span className="hidden max-w-36 text-left sm:block"><span className="block truncate text-xs font-semibold">{userName}</span><span className="block truncate text-[10px] text-slate-500">{email}</span></span><ChevronDown className="hidden h-3.5 w-3.5 text-slate-400 sm:block" /></summary><div className="absolute right-0 top-11 z-30 w-48 rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl"><Link href="/workspace/settings" className="block rounded-lg px-3 py-2 text-sm text-slate-700 hover:bg-slate-50">Profile & settings</Link><button onClick={() => signOut({ redirectTo: "/auth/signin" })} className="w-full rounded-lg px-3 py-2 text-left text-sm text-rose-700 hover:bg-rose-50">Sign out</button></div></details>
          </div>
        </header>
        <main className="mx-auto max-w-[1440px] px-4 py-7 sm:px-7 lg:px-9">{children}</main>
      </div>
    </div>
  );
}
