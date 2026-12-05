import { redirect } from "next/navigation";
import { requireAdminPage } from "@/lib/admin/server";

export default async function AdminIndexPage() {
  const admin = await requireAdminPage();
  redirect(admin.role === "SUPPORT" ? "/admin/workspaces" : "/admin/dashboard");
}
