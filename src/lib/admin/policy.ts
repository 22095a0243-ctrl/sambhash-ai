export const platformRoles = ["USER", "SUPPORT", "ADMIN", "SUPERADMIN"] as const;
export type PlatformRole = (typeof platformRoles)[number];
export type AdminRole = Exclude<PlatformRole, "USER">;

export function isAdminRole(role: string | null | undefined): role is AdminRole {
  return role === "SUPPORT" || role === "ADMIN" || role === "SUPERADMIN";
}

export function canEnterAdmin(role: string | null | undefined): role is AdminRole {
  return isAdminRole(role);
}

export function canManageTeam(role: string | null | undefined) {
  return role === "SUPERADMIN";
}

export function canWritePlatformData(role: string | null | undefined) {
  return role === "ADMIN" || role === "SUPERADMIN";
}

export function isRateLimited(failedCount: number, lockedUntil: Date | null, now: Date) {
  return (lockedUntil !== null && lockedUntil > now) || failedCount >= 5;
}

export function isInviteUsable(usedAt: Date | null, expiresAt: Date, now: Date) {
  return usedAt === null && expiresAt > now;
}

export function isAdminOtpUsable(usedAt: Date | null, expiresAt: Date, attempts: number, now: Date) {
  return usedAt === null && expiresAt > now && attempts < 5;
}

export function canRemoveSuperadmin(role: string, targetId: string, actorId: string, superadminCount: number) {
  if (targetId === actorId) return false;
  if (role === "SUPERADMIN" && superadminCount <= 1) return false;
  return true;
}

export function calculateCreditAdjustment(balance: number, delta: number) {
  const nextBalance = Math.round((balance + delta) * 10_000) / 10_000;
  if (!Number.isFinite(nextBalance) || nextBalance < 0) return null;
  return nextBalance;
}

export function buildCreditAuditMetadata(amount: number, reason: string, balanceAfter: number) {
  return { amount, reason, balanceAfter, ledgerType: "ADJUSTMENT" };
}
