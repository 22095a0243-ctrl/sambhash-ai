import { redirect } from "next/navigation";
import BillingWorkspace, { type PaymentRow } from "@/components/workspace/BillingWorkspace";
import { getWorkspaceContext } from "@/lib/auth-workspace";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export default async function BillingPage() {
  const context = await getWorkspaceContext();
  if (!context) redirect("/auth/signin");
  const [workspace, rows] = await Promise.all([
    prisma.workspace.findFirst({ where: { id: context.workspaceId }, select: { creditBalance: true } }),
    prisma.paymentOrder.findMany({ where: { workspaceId: context.workspaceId }, orderBy: { createdAt: "desc" }, take: 50, select: { id: true, amountPaise: true, credits: true, currency: true, status: true, createdAt: true, providerPaymentId: true } }),
  ]);
  const paymentOrders: PaymentRow[] = rows.map((row) => ({ ...row, credits: Number(row.credits), createdAt: row.createdAt.toISOString() }));
  return <BillingWorkspace balance={Number(workspace?.creditBalance ?? 0)} paymentOrders={paymentOrders} razorpayKeyId={process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID ?? ""} />;
}
