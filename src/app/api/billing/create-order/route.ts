import { NextResponse } from "next/server";
import { z } from "zod";
import { getWorkspaceContext } from "@/lib/auth-workspace";
import { getCheckoutAmounts } from "@/lib/razorpay-billing";
import { prisma } from "@/lib/prisma";

const schema = z.object({ amount: z.number().finite().min(100).max(1_000_000).refine((value) => Math.abs(value * 100 - Math.round(value * 100)) < 1e-7, "Use at most two decimal places.") }).strict();

export async function POST(request: Request) {
  const context = await getWorkspaceContext();
  if (!context) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Enter an amount of at least ₹100 (maximum ₹10,00,000)." }, { status: 400 });

  const keyId = process.env.RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  if (!keyId || !keySecret) return NextResponse.json({ error: "Razorpay is not configured. Add the server-side test keys." }, { status: 503 });
  if (!keyId.startsWith("rzp_test_")) return NextResponse.json({ error: "Billing is restricted to Razorpay test mode in this environment." }, { status: 503 });

  const amounts = getCheckoutAmounts(parsed.data.amount);
  const workspace = await prisma.workspace.findUnique({ where: { id: context.workspaceId }, select: { name: true } });
  if (!workspace) return NextResponse.json({ error: "Workspace not found." }, { status: 404 });
  const receipt = `credit_${context.workspaceId.slice(-12)}_${Date.now()}`;
  const razorpayResponse = await fetch("https://api.razorpay.com/v1/orders", {
    method: "POST",
    headers: {
      Authorization: `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString("base64")}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ amount: amounts.totalPaise, currency: "INR", receipt, notes: { workspaceId: context.workspaceId, creditAmountRupees: (amounts.basePaise / 100).toFixed(2), gstPaise: String(amounts.gstPaise) } }),
    cache: "no-store",
  });
  const orderJson: unknown = await razorpayResponse.json().catch(() => null);
  const order = z.object({ id: z.string(), amount: z.number().int(), currency: z.string() }).safeParse(orderJson);
  if (!razorpayResponse.ok || !order.success || order.data.amount !== amounts.totalPaise || order.data.currency !== "INR") {
    return NextResponse.json({ error: "Razorpay could not create the payment order." }, { status: 502 });
  }

  const paymentOrder = await prisma.paymentOrder.create({
    data: {
      workspaceId: context.workspaceId,
      provider: "razorpay",
      providerOrderId: order.data.id,
      amountPaise: order.data.amount,
      credits: amounts.basePaise / 100,
      currency: "INR",
      status: "CREATED",
    },
    select: { id: true },
  });
  return NextResponse.json({ orderId: order.data.id, amount: order.data.amount, currency: order.data.currency, keyId, paymentOrderId: paymentOrder.id, basePaise: amounts.basePaise, gstPaise: amounts.gstPaise, workspaceName: workspace.name });
}
