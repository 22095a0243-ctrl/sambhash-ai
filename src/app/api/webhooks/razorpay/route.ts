import { NextResponse } from "next/server";
import { z } from "zod";
import { canGrantPayment, paymentCreditKey, verifyRazorpaySignature } from "@/lib/razorpay-billing";
import { prisma } from "@/lib/prisma";

const entitySchema = z.object({ id: z.string().optional(), order_id: z.string().optional(), amount: z.number().int().nonnegative().optional(), status: z.string().optional() }).passthrough();
const payloadSchema = z.object({
  payment: z.object({ entity: entitySchema }).optional(),
  order: z.object({ entity: entitySchema }).optional(),
}).passthrough();
const eventSchema = z.object({ event: z.string(), payload: payloadSchema }).passthrough();

export async function POST(request: Request) {
  const rawBody = await request.text();
  const signature = request.headers.get("x-razorpay-signature");
  const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!webhookSecret) return NextResponse.json({ error: "Webhook secret is not configured." }, { status: 503 });
  if (!verifyRazorpaySignature(rawBody, signature, webhookSecret)) return NextResponse.json({ error: "Invalid webhook signature." }, { status: 400 });
  let rawJson: unknown;
  try { rawJson = JSON.parse(rawBody); } catch { return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 }); }
  const parsed = eventSchema.safeParse(rawJson);
  if (!parsed.success) return NextResponse.json({ error: "Invalid Razorpay event payload." }, { status: 400 });
  const { event, payload } = parsed.data;
  if (!["payment.captured", "order.paid", "payment.failed"].includes(event)) return NextResponse.json({ received: true, ignored: true });
  const payment = payload.payment?.entity;
  const order = payload.order?.entity;
  const orderId = payment?.order_id ?? order?.id;
  if (!orderId) return NextResponse.json({ error: "Payment order ID is missing." }, { status: 400 });

  const savedOrder = await prisma.paymentOrder.findFirst({ where: { provider: "razorpay", providerOrderId: orderId }, select: { id: true, workspaceId: true, amountPaise: true, credits: true, status: true } });
  if (!savedOrder) return NextResponse.json({ error: "Unknown payment order." }, { status: 404 });
  if (event === "payment.failed") {
    await prisma.paymentOrder.updateMany({ where: { id: savedOrder.id, status: { not: "PAID" } }, data: { status: "FAILED", providerPaymentId: payment?.id ?? undefined } });
    return NextResponse.json({ received: true, failed: true });
  }
  const capturedAmount = payment?.amount ?? order?.amount;
  if (capturedAmount !== savedOrder.amountPaise) return NextResponse.json({ error: "Captured amount does not match the saved order." }, { status: 400 });

  const result = await prisma.$transaction(async (tx) => {
    const claimed = await tx.paymentOrder.updateMany({ where: { id: savedOrder.id, status: { not: "PAID" } }, data: { status: "PAID", providerPaymentId: payment?.id ?? undefined, verifiedAt: new Date() } });
    if (!canGrantPayment(savedOrder.status) || claimed.count === 0) return { credited: false, alreadyPaid: true };
    const wallet = await tx.workspace.update({ where: { id: savedOrder.workspaceId }, data: { creditBalance: { increment: savedOrder.credits } }, select: { creditBalance: true } });
    await tx.creditLedger.create({ data: {
      workspaceId: savedOrder.workspaceId,
      kind: "TOP_UP",
      amount: savedOrder.credits,
      balanceAfter: wallet.creditBalance,
      description: "Razorpay credits purchase (GST excluded)",
      paymentOrderId: savedOrder.id,
      idempotencyKey: paymentCreditKey(savedOrder.id),
      metadata: { provider: "razorpay", providerOrderId: orderId, providerPaymentId: payment?.id ?? null, amountPaise: savedOrder.amountPaise },
    } });
    return { credited: true, alreadyPaid: false };
  });
  return NextResponse.json({ received: true, ...result });
}
