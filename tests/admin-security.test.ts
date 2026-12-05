import assert from "node:assert/strict";
import test from "node:test";
import { canEnterAdmin, canManageTeam, canWritePlatformData, canRemoveSuperadmin, calculateCreditAdjustment, buildCreditAuditMetadata, isInviteUsable, isAdminOtpUsable } from "../src/lib/admin/policy";
import { ADMIN_LOGIN_MAX_ATTEMPTS, ADMIN_LOGIN_WINDOW_MS, nextFailureState, loginBucketLocked } from "../src/lib/admin/login-limit";

test("admin route role checks deny customers and preserve support read-only access", () => {
  assert.equal(canEnterAdmin("USER"), false);
  assert.equal(canEnterAdmin("SUPPORT"), true);
  assert.equal(canManageTeam("ADMIN"), false);
  assert.equal(canManageTeam("SUPERADMIN"), true);
  assert.equal(canWritePlatformData("SUPPORT"), false);
  assert.equal(canWritePlatformData("ADMIN"), true);
});

test("login rate limit blocks at five failures and resets after fifteen minutes", () => {
  const now = new Date("2026-12-05T10:00:00.000Z");
  const windowStartedAt = new Date(now.getTime() - ADMIN_LOGIN_WINDOW_MS + 1);
  assert.equal(loginBucketLocked(ADMIN_LOGIN_MAX_ATTEMPTS - 1, windowStartedAt, null, now), false);
  assert.equal(loginBucketLocked(ADMIN_LOGIN_MAX_ATTEMPTS, windowStartedAt, null, now), true);
  assert.equal(loginBucketLocked(ADMIN_LOGIN_MAX_ATTEMPTS, new Date(now.getTime() - ADMIN_LOGIN_WINDOW_MS), null, now), false);
  const next = nextFailureState({ failedCount: 9, windowStartedAt: now, lockedUntil: null }, now);
  assert.equal(next.failedCount, 10);
  assert.ok(next.lockedUntil && next.lockedUntil.getTime() > now.getTime());
});

test("invite links expire and can only be used once", () => {
  const now = new Date("2026-12-05T10:00:00.000Z");
  const expiry = new Date(now.getTime() + 60_000);
  assert.equal(isInviteUsable(null, expiry, now), true);
  assert.equal(isInviteUsable(new Date(now.getTime() - 1), expiry, now), false);
  assert.equal(isInviteUsable(null, now, now), false);
});

test("email OTPs expire, are single-use, and stop after five failed attempts", () => {
  const now = new Date("2026-12-05T10:00:00.000Z");
  assert.equal(isAdminOtpUsable(null, new Date(now.getTime() + 1), 0, now), true);
  assert.equal(isAdminOtpUsable(null, now, 0, now), false);
  assert.equal(isAdminOtpUsable(new Date(now.getTime() - 1), new Date(now.getTime() + 1), 0, now), false);
  assert.equal(isAdminOtpUsable(null, new Date(now.getTime() + 1), 5, now), false);
});

test("last SUPERADMIN cannot be removed and staff cannot remove themselves", () => {
  assert.equal(canRemoveSuperadmin("SUPERADMIN", "root", "other", 1), false);
  assert.equal(canRemoveSuperadmin("SUPERADMIN", "root", "other", 2), true);
  assert.equal(canRemoveSuperadmin("ADMIN", "same", "same", 5), false);
});

test("credit adjustment records a balanced ledger audit payload and rejects negative balances", () => {
  assert.equal(calculateCreditAdjustment(10, -3), 7);
  assert.equal(calculateCreditAdjustment(2, -3), null);
  assert.deepEqual(buildCreditAuditMetadata(3, "support correction", 7), {
    amount: 3,
    reason: "support correction",
    balanceAfter: 7,
    ledgerType: "ADJUSTMENT",
  });
});
