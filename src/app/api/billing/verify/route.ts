import { NextResponse } from "next/server";
import { z } from "zod";
import { getWorkspaceContext } from "@/lib/auth-workspace";
import { verifyRazorpaySignature } from "@/lib/razorpay-billing";
import { prisma } from "@/lib/prisma";

const schema = z.object({ razorpay_order_id: z.string().min(1).max(100), razorpay_payment_id: z.string().min(1).max(100), razorpay_signature: z.string().regex(/^[a-f0-9]{64}$/i) }).strict();

export async function POST(request: Request) {
  const context = await getWorkspaceContext();
  if (!context) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid Razorpay payment response." }, { status: 400 });
  const secret = process.env.RAZORPAY_KEY_SECRET;
  if (!secret) return NextResponse.json({ error: "Razorpay is not configured." }, { status: 503 });
  const { razorpay_order_id: orderId, razorpay_payment_id: paymentId, razorpay_signature: signature } = parsed.data;
  if (!verifyRazorpaySignature(`${orderId}|${paymentId}`, signature, secret)) return NextResponse.json({ error: "Payment signature verification failed." }, { status: 400 });
  const paymentOrder = await prisma.paymentOrder.findFirst({ where: { workspaceId: context.workspaceId, providerOrderId: orderId }, select: { id: true, status: true } });
  if (!paymentOrder) return NextResponse.json({ error: "Payment order not found for this workspace." }, { status: 404 });
  if (paymentOrder.status !== "PAID" && paymentOrder.status !== "FAILED") {
    await prisma.paymentOrder.updateMany({ where: { id: paymentOrder.id, workspaceId: context.workspaceId, status: { not: "PAID" } }, data: { status: "PENDING", providerPaymentId: paymentId, verifiedAt: new Date() } });
  }
  return NextResponse.json({ verified: true, credited: paymentOrder.status === "PAID", message: paymentOrder.status === "PAID" ? "Payment was already credited." : "Signature verified. Credits will be added after Razorpay confirms payment by webhook." });
}
