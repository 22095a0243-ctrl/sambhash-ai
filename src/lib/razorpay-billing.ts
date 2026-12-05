import { createHmac, timingSafeEqual } from "node:crypto";

export function verifyRazorpaySignature(payload: string, signature: string | null, secret: string): boolean {
  if (!signature || !/^[a-f0-9]{64}$/i.test(signature)) return false;
  const expected = createHmac("sha256", secret).update(payload).digest();
  const provided = Buffer.from(signature, "hex");
  return provided.length === expected.length && timingSafeEqual(expected, provided);
}

export function paymentCreditKey(paymentOrderId: string): string {
  return `razorpay:credit:${paymentOrderId}`;
}

export function canGrantPayment(status: string): boolean {
  return status !== "PAID";
}

export function getCheckoutAmounts(baseRupees: number) {
  const basePaise = Math.round(baseRupees * 100);
  const gstPaise = Math.round(basePaise * 0.18);
  return { basePaise, gstPaise, totalPaise: basePaise + gstPaise };
}
