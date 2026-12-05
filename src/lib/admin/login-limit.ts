export const ADMIN_LOGIN_WINDOW_MS = 15 * 60 * 1000;
export const ADMIN_LOGIN_MAX_ATTEMPTS = 5;
export const ADMIN_ACCOUNT_LOCK_THRESHOLD = 10;
export const ADMIN_ACCOUNT_LOCK_MS = 30 * 60 * 1000;

export function loginBucketLocked(failedCount: number, windowStartedAt: Date, lockedUntil: Date | null, now: Date) {
  if (lockedUntil && lockedUntil > now) return true;
  if (now.getTime() - windowStartedAt.getTime() >= ADMIN_LOGIN_WINDOW_MS) return false;
  return failedCount >= ADMIN_LOGIN_MAX_ATTEMPTS;
}

export function nextFailureState(previous: { failedCount: number; windowStartedAt: Date; lockedUntil: Date | null } | null, now: Date) {
  const reset = !previous || now.getTime() - previous.windowStartedAt.getTime() >= ADMIN_LOGIN_WINDOW_MS;
  const failedCount = reset ? 1 : previous.failedCount + 1;
  const lockedUntil = failedCount >= ADMIN_ACCOUNT_LOCK_THRESHOLD ? new Date(now.getTime() + ADMIN_ACCOUNT_LOCK_MS) : null;
  return { failedCount, windowStartedAt: reset ? now : previous.windowStartedAt, lockedUntil };
}
