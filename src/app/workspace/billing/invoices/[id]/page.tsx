import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, FileText } from "lucide-react";
import { getWorkspaceContext } from "@/lib/auth-workspace";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";
const inr = (paise: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: 2 }).format(paise / 100);

export default async function InvoicePage({ params }: { params: Promise<{ id: string }> }) {
  const context = await getWorkspaceContext();
  if (!context) redirect("/auth/signin");
  const { id } = await params;
  const order = await prisma.paymentOrder.findFirst({ where: { id, workspaceId: context.workspaceId }, include: { workspace: { select: { name: true, slug: true } } } });
  if (!order) notFound();
  const taxablePaise = Math.round(Number(order.credits) * 100);
  const gstPaise = Math.max(0, order.amountPaise - taxablePaise);
  const halfGstPaise = Math.floor(gstPaise / 2);
  const invoiceNumber = `SAMB-${order.createdAt.getUTCFullYear()}-${order.id.slice(-8).toUpperCase()}`;
  return <div className="mx-auto max-w-3xl"><Link href="/workspace/billing" className="inline-flex items-center gap-2 text-sm font-semibold text-slate-600 hover:text-slate-900"><ArrowLeft className="h-4 w-4" />Back to billing</Link><article className="mt-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-10"><div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-6"><div><span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600"><FileText className="h-5 w-5" /></span><h1 className="mt-4 text-2xl font-bold">{order.status === "PAID" ? "Tax invoice" : "Payment order"}</h1><p className="mt-1 text-sm text-slate-500">{invoiceNumber}</p></div><span className={`rounded-full px-3 py-1.5 text-xs font-semibold ${order.status === "PAID" ? "bg-emerald-50 text-emerald-700" : order.status === "FAILED" ? "bg-rose-50 text-rose-700" : "bg-amber-50 text-amber-800"}`}>{order.status}</span></div><div className="grid gap-6 border-b border-slate-100 py-6 sm:grid-cols-2"><div><p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">Billed to</p><p className="mt-2 font-semibold">{order.workspace.name}</p><p className="mt-1 text-xs text-slate-500">Workspace: {order.workspace.slug}</p></div><div><p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">Order details</p><p className="mt-2 text-sm">Date: {order.createdAt.toLocaleDateString("en-IN")}</p><p className="mt-1 break-all font-mono text-xs text-slate-500">Order ID: {order.providerOrderId ?? order.id}</p>{order.providerPaymentId && <p className="mt-1 break-all font-mono text-xs text-slate-500">Payment ID: {order.providerPaymentId}</p>}</div></div><div className="py-6"><div className="grid grid-cols-[1fr_auto] gap-3 border-b border-slate-100 pb-3 text-xs font-bold uppercase tracking-wide text-slate-400"><span>Description</span><span>Amount</span></div><div className="grid grid-cols-[1fr_auto] gap-3 border-b border-slate-100 py-4 text-sm"><span>Workspace calling credits</span><span>{inr(taxablePaise)}</span></div><div className="grid grid-cols-[1fr_auto] gap-3 py-2 text-sm text-slate-600"><span>CGST (9%)</span><span>{inr(halfGstPaise)}</span></div><div className="grid grid-cols-[1fr_auto] gap-3 py-2 text-sm text-slate-600"><span>SGST (9%)</span><span>{inr(gstPaise - halfGstPaise)}</span></div><div className="mt-2 grid grid-cols-[1fr_auto] gap-3 border-t border-slate-200 pt-4 text-base font-bold"><span>Total {order.status === "PAID" ? "paid" : "due"}</span><span>{inr(order.amountPaise)}</span></div></div><p className="rounded-xl bg-slate-50 p-4 text-xs leading-5 text-slate-500">{order.status === "PAID" ? "Payment received. Credits are added to your workspace wallet after the signed Razorpay webhook is processed." : "This is an order summary. It becomes a paid receipt after Razorpay confirms the payment."}</p></article></div>;
}
