"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Activity, Building2, CreditCard, FileClock, Headphones, LayoutDashboard, PhoneCall, Shield, Users, Wallet } from "lucide-react";
import type { AdminRole } from "@/lib/admin/policy";

const links = [
  { href: "/admin/dashboard", label: "Dashboard", icon: LayoutDashboard, roles: ["ADMIN", "SUPERADMIN"] },
  { href: "/admin/workspaces", label: "Workspaces", icon: Building2, roles: ["SUPPORT", "ADMIN", "SUPERADMIN"] },
  { href: "/admin/users", label: "Users", icon: Users, roles: ["SUPPORT", "ADMIN", "SUPERADMIN"] },
  { href: "/admin/leads", label: "Leads", icon: Users, roles: ["ADMIN", "SUPERADMIN"] },
  { href: "/admin/campaigns", label: "Campaigns", icon: PhoneCall, roles: ["ADMIN", "SUPERADMIN"] },
  { href: "/admin/conversations", label: "Conversations", icon: Headphones, roles: ["SUPPORT", "ADMIN", "SUPERADMIN"] },
  { href: "/admin/credits", label: "Credits", icon: Wallet, roles: ["ADMIN", "SUPERADMIN"] },
  { href: "/admin/payments", label: "Payments", icon: CreditCard, roles: ["ADMIN", "SUPERADMIN"] },
  { href: "/admin/audit", label: "Audit log", icon: FileClock, roles: ["ADMIN", "SUPERADMIN"] },
  { href: "/admin/team", label: "Admin team", icon: Shield, roles: ["SUPERADMIN"] },
] as const;

export default function AdminSidebar({ role }: { role: AdminRole }) {
  const pathname = usePathname();
  return <nav aria-label="Admin navigation" className="space-y-1">
    {links.filter((link) => (link.roles as readonly string[]).includes(role)).map(({ href, label, icon: Icon }) => {
      const active = pathname === href || pathname.startsWith(`${href}/`);
      return <Link key={href} href={href} className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${active ? "bg-indigo-500/15 text-indigo-200" : "text-slate-400 hover:bg-slate-800 hover:text-white"}`}><Icon className="h-4 w-4" />{label}</Link>;
    })}
  </nav>;
}
