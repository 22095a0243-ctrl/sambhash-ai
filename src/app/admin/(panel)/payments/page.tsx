import { prisma } from "@/lib/prisma";
import { requireAdminPage } from "@/lib/admin/server";
import AdminPaymentsTable, { type AdminPaymentRow } from "@/components/admin/AdminPaymentsTable";

export default async function AdminPaymentsPage() {
  await requireAdminPage(["ADMIN", "SUPERADMIN"]);
  const payments = await prisma.paymentOrder.findMany({ include: { workspace: { select: { name: true } } }, orderBy: { createdAt: "desc" }, take: 200 });
  const rows: AdminPaymentRow[] = payments.map((payment) => ({ id: payment.id, workspaceName: payment.workspace.name, providerOrderId: payment.providerOrderId, providerPaymentId: payment.providerPaymentId, status: payment.status, amountPaise: payment.amountPaise, credits: payment.credits.toString(), createdAt: payment.createdAt.toISOString() }));
  return <><p className="text-xs font-bold uppercase tracking-[0.2em] text-indigo-300">Billing operations</p><h1 className="mt-2 text-3xl font-bold">Payments</h1><p className="mt-2 text-sm text-slate-400">Razorpay order history and verified statuses. Payment records are read-only here.</p><AdminPaymentsTable rows={rows} /></>;
}
