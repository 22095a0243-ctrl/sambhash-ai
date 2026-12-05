import { compare } from "bcryptjs";
import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { hashAdminToken } from "@/lib/admin/tokens";
import { loginBucketLocked, nextFailureState, ADMIN_ACCOUNT_LOCK_THRESHOLD, ADMIN_ACCOUNT_LOCK_MS } from "@/lib/admin/login-limit";
import { createAdminSession, isSameOriginMutation, requestMetadata, writeAdminAudit } from "@/lib/admin/server";

const schema = z.object({ email: z.string().trim().email().max(254), password: z.string().min(1).max(128) });
const invalidCredentials = "Invalid email or password";

async function getBucket(key: string) {
  return prisma.adminLoginBucket.findUnique({ where: { keyHash: hashAdminToken(key) } });
}

async function isBlocked(ipKey: string, accountKey: string, now: Date) {
  const [ipBucket, accountBucket] = await Promise.all([getBucket(ipKey), getBucket(accountKey)]);
  return Boolean(ipBucket && loginBucketLocked(ipBucket.failedCount, ipBucket.windowStartedAt, ipBucket.lockedUntil, now))
    || Boolean(accountBucket?.lockedUntil && accountBucket.lockedUntil > now);
}

async function recordFailure(key: string, lockAccount: boolean, now: Date) {
  const keyHash = hashAdminToken(key);
  const previous = await prisma.adminLoginBucket.findUnique({ where: { keyHash } });
  const state = nextFailureState(previous, now);
  const lockedUntil = lockAccount && state.failedCount >= ADMIN_ACCOUNT_LOCK_THRESHOLD
    ? new Date(now.getTime() + ADMIN_ACCOUNT_LOCK_MS)
    : state.lockedUntil;
  await prisma.adminLoginBucket.upsert({
    where: { keyHash },
    create: { keyHash, ...state, lockedUntil },
    update: { ...state, lockedUntil },
  });
}

async function clearBucket(key: string) {
  await prisma.adminLoginBucket.deleteMany({ where: { keyHash: hashAdminToken(key) } });
}

export async function POST(request: Request) {
  if (!isSameOriginMutation(request)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const raw: unknown = await request.json().catch(() => null);
  const parsed = schema.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ error: invalidCredentials }, { status: 401 });

  const email = parsed.data.email.toLowerCase();
  const { ip } = await requestMetadata(request);
  const ipKey = `admin-login-ip-email:${email}:${ip ?? "unknown"}`;
  const accountKey = `admin-login-account:${email}`;
  const now = new Date();

  try {
    if (await isBlocked(ipKey, accountKey, now)) return NextResponse.json({ error: invalidCredentials }, { status: 401 });

    const user = await prisma.user.findUnique({
      where: { email },
      include: { adminControl: { select: { isDisabled: true, forcePasswordResetAt: true } } },
    });
    const isStaff = user && ["SUPPORT", "ADMIN", "SUPERADMIN"].includes(user.platformRole);
    const passwordValid = Boolean(user?.passwordHash && await compare(parsed.data.password, user.passwordHash));
    const accountEnabled = !user?.adminControl?.isDisabled && !user?.adminControl?.forcePasswordResetAt;
    if (!user || !isStaff || !passwordValid || !accountEnabled) {
      await Promise.all([recordFailure(ipKey, false, now), recordFailure(accountKey, true, now)]);
      await writeAdminAudit({
        adminId: isStaff ? user.id : null,
        action: "login_failed",
        targetType: "admin_user",
        targetId: isStaff ? user.id : null,
        metadata: { emailHash: hashAdminToken(email) },
        request,
      });
      return NextResponse.json({ error: invalidCredentials }, { status: 401 });
    }

    await Promise.all([clearBucket(ipKey), clearBucket(accountKey)]);
    const response = await createAdminSession({ id: user.id, platformRole: user.platformRole as "SUPPORT" | "ADMIN" | "SUPERADMIN" }, request);
    await writeAdminAudit({ adminId: user.id, action: "login_succeeded", targetType: "admin_user", targetId: user.id, metadata: { method: "email_password", role: user.platformRole }, request });
    return response;
  } catch {
    return NextResponse.json({ error: "Unable to sign in. Please try again." }, { status: 503 });
  }
}
