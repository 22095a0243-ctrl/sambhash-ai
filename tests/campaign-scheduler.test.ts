import assert from "node:assert/strict";
import test from "node:test";
import { isWithinCallingWindow, makeAttemptIdempotencyKey, nextAllowedCallTime, nextAttemptNumber, shouldRetry } from "../src/lib/campaign-scheduler";

const weekdays = [1, 2, 3, 4, 5];

test("retries No answer until the max-attempt cap", () => {
  assert.equal(shouldRetry("No answer", 1, true, 3), true);
  assert.equal(nextAttemptNumber([{ attemptNumber: 1, status: "NO_ANSWER", outcome: "No answer" }], true, 3), 2);
  assert.equal(shouldRetry("No answer", 3, true, 3), false);
  assert.equal(nextAttemptNumber([{ attemptNumber: 3, status: "NO_ANSWER", outcome: "No answer" }], true, 3), null);
  assert.equal(shouldRetry("Call back", 1, true, 3), false);
  assert.equal(shouldRetry("No answer", 1, false, 3), false);
});

test("calls only within configured local weekdays and hours", () => {
  assert.equal(isWithinCallingWindow(new Date("2026-12-07T03:30:00.000Z"), "Asia/Kolkata", "09:00", "18:00", weekdays), true);
  assert.equal(isWithinCallingWindow(new Date("2026-12-07T03:29:00.000Z"), "Asia/Kolkata", "09:00", "18:00", weekdays), false);
  assert.equal(isWithinCallingWindow(new Date("2026-12-07T12:30:00.000Z"), "Asia/Kolkata", "09:00", "18:00", weekdays), false);
  assert.equal(isWithinCallingWindow(new Date("2026-12-06T05:00:00.000Z"), "Asia/Kolkata", "09:00", "18:00", weekdays), false);
});

test("schedules the next weekday opening in the campaign timezone", () => {
  const next = nextAllowedCallTime(new Date("2026-12-06T10:00:00.000Z"), "Asia/Kolkata", "09:00", "18:00", weekdays);
  assert.equal(next.toISOString(), "2026-12-07T03:30:00.000Z");
});

test("does not create another attempt while one is active or after a terminal outcome", () => {
  assert.equal(nextAttemptNumber([], true, 3), 1);
  assert.equal(nextAttemptNumber([{ attemptNumber: 1, status: "QUEUED", outcome: null }], true, 3), null);
  assert.equal(nextAttemptNumber([{ attemptNumber: 1, status: "IN_PROGRESS", outcome: null }], true, 3), null);
  assert.equal(nextAttemptNumber([{ attemptNumber: 1, status: "COMPLETED", outcome: "Interested" }], true, 3), null);
  const firstKey = makeAttemptIdempotencyKey("campaign-a", "lead-a", 1);
  const retriedKey = makeAttemptIdempotencyKey("campaign-a", "lead-a", 2);
  assert.equal(firstKey, makeAttemptIdempotencyKey("campaign-a", "lead-a", 1));
  assert.notEqual(firstKey, retriedKey);
  assert.equal(new Set([firstKey, makeAttemptIdempotencyKey("campaign-a", "lead-a", 1)]).size, 1);
});
