import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { loginBucketLocked, nextFailureState } from "@/lib/admin/login-limit";
import { hashAdminToken } from "@/lib/admin/tokens";
import { createAdminSession, isSameOriginMutation, requestMetadata, writeAdminAudit } from "@/lib/admin/server";
import { isAdminOtpUsable } from "@/lib/admin/policy";

const schema = z.object({ email: z.string().trim().email().max(254), code: z.string().regex(/^\d{6}$/) });
const invalidMessage = "That code is invalid or expired. Request a new code and try again.";

async function recordFailure(key: string, now: Date) {
  const keyHash = hashAdminToken(key);
  const previous = await prisma.adminLoginBucket.findUnique({ where: { keyHash } });
  const state = nextFailureState(previous, now);
  await prisma.adminLoginBucket.upsert({ where: { keyHash }, create: { keyHash, ...state }, update: state });
}

function hashesMatch(expected: string, actual: string) {
  const left = Buffer.from(expected, "hex");
  const right = Buffer.from(actual, "hex");
  return left.length === right.length && timingSafeEqual(left, right);
}

export async function POST(request: Request) {
  if (!isSameOriginMutation(request)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const raw: unknown = await request.json().catch(() => null);
  const parsed = schema.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ error: invalidMessage }, { status: 401 });

  const email = parsed.data.email.toLowerCase();
  const { ip } = await requestMetadata(request);
  const now = new Date();
  const rateKey = `admin-otp-verify:${email}:${ip ?? "unknown"}`;
  const rateHash = hashAdminToken(rateKey);
  const rateBucket = await prisma.adminLoginBucket.findUnique({ where: { keyHash: rateHash } });
  if (rateBucket && loginBucketLocked(rateBucket.failedCount, rateBucket.windowStartedAt, rateBucket.lockedUntil, now)) {
    return NextResponse.json({ error: invalidMessage }, { status: 401 });
  }

  const user = await prisma.user.findUnique({ where: { email }, select: { id: true, platformRole: true, adminControl: { select: { isDisabled: true } } } });
  const isStaff = user && ["SUPPORT", "ADMIN", "SUPERADMIN"].includes(user.platformRole) && !user.adminControl?.isDisabled;
  const otp = isStaff ? await prisma.adminEmailOtp.findFirst({ where: { userId: user.id, usedAt: null, expiresAt: { gt: now }, attempts: { lt: 5 } }, orderBy: { createdAt: "desc" } }) : null;
  const expectedHash = otp && user ? hashAdminToken(`admin-email-otp:${user.id}:${parsed.data.code}`) : "";

  if (!user || !isStaff || !otp || !isAdminOtpUsable(otp.usedAt, otp.expiresAt, otp.attempts, now) || !hashesMatch(otp.codeHash, expectedHash)) {
    await recordFailure(rateKey, now);
    if (otp && isStaff && !hashesMatch(otp.codeHash, expectedHash)) {
      const failedAttempts = otp.attempts + 1;
      await prisma.adminEmailOtp.updateMany({ where: { id: otp.id, usedAt: null, attempts: otp.attempts }, data: { attempts: { increment: 1 }, ...(failedAttempts >= 5 ? { usedAt: now } : {}) } });
    }
    await writeAdminAudit({ adminId: isStaff ? user.id : null, action: "login_otp_failed", targetType: "admin_user", targetId: isStaff ? user.id : null, metadata: { emailHash: hashAdminToken(email) }, request });
    return NextResponse.json({ error: invalidMessage }, { status: 401 });
  }

  const consumed = await prisma.adminEmailOtp.updateMany({ where: { id: otp.id, usedAt: null, expiresAt: { gt: now }, attempts: { lt: 5 } }, data: { usedAt: now } });
  if (consumed.count !== 1) return NextResponse.json({ error: invalidMessage }, { status: 401 });
  await prisma.adminLoginBucket.deleteMany({ where: { keyHash: rateHash } });
  await writeAdminAudit({ adminId: user.id, action: "login_otp_verified", targetType: "admin_user", targetId: user.id, request });
  await writeAdminAudit({ adminId: user.id, action: "login_succeeded", targetType: "admin_user", targetId: user.id, metadata: { method: "email_otp" }, request });
  return createAdminSession({ id: user.id, platformRole: user.platformRole as "SUPPORT" | "ADMIN" | "SUPERADMIN" }, request);
}
