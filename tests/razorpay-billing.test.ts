import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import test from "node:test";
import { createPlivoCallbackToken, escapeXml, verifyPlivoCallbackToken } from "../src/lib/call-provider";
import { canGrantPayment, getCheckoutAmounts, paymentCreditKey, verifyRazorpaySignature } from "../src/lib/razorpay-billing";

const sign = (value: string, secret: string) => createHmac("sha256", secret).update(value).digest("hex");

test("verifies checkout signature over order_id|payment_id", () => {
  const secret = "test_secret";
  const signedPayload = "order_test_123|pay_test_456";
  assert.equal(verifyRazorpaySignature(signedPayload, sign(signedPayload, secret), secret), true);
  assert.equal(verifyRazorpaySignature(`${signedPayload}x`, sign(signedPayload, secret), secret), false);
  assert.equal(verifyRazorpaySignature(signedPayload, null, secret), false);
  assert.equal(verifyRazorpaySignature(signedPayload, "invalid", secret), false);
});

test("verifies webhook signature against the exact raw body", () => {
  const secret = "webhook_test_secret";
  const raw = '{"event":"payment.captured","payload":{"id":"pay_test_123"}}';
  assert.equal(verifyRazorpaySignature(raw, sign(raw, secret), secret), true);
  assert.equal(verifyRazorpaySignature(JSON.stringify(JSON.parse(raw)), sign(`${raw} `, secret), secret), false);
});

test("adds 18 percent GST in paise and keeps credit value tax-exclusive", () => {
  assert.deepEqual(getCheckoutAmounts(100), { basePaise: 10_000, gstPaise: 1_800, totalPaise: 11_800 });
  assert.deepEqual(getCheckoutAmounts(100.5), { basePaise: 10_050, gstPaise: 1_809, totalPaise: 11_859 });
});

test("payment credit key is stable and paid orders cannot be credited again", () => {
  assert.equal(paymentCreditKey("order-db-1"), paymentCreditKey("order-db-1"));
  assert.notEqual(paymentCreditKey("order-db-1"), paymentCreditKey("order-db-2"));
  assert.equal(canGrantPayment("CREATED"), true);
  assert.equal(canGrantPayment("PENDING"), true);
  assert.equal(canGrantPayment("PAID"), false);
});

test("Plivo callbacks are attempt-bound and reject altered callback tokens", () => {
  const token = createPlivoCallbackToken("attempt-123", "plivo-test-secret");
  assert.equal(verifyPlivoCallbackToken("attempt-123", token, "plivo-test-secret"), true);
  assert.equal(verifyPlivoCallbackToken("attempt-456", token, "plivo-test-secret"), false);
  assert.equal(verifyPlivoCallbackToken("attempt-123", `${token.slice(0, -1)}0`, "plivo-test-secret"), false);
  assert.equal(escapeXml("<speak&\"now\">"), "&lt;speak&amp;&quot;now&quot;&gt;");
});
