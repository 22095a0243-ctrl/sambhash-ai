import { randomInt } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { ADMIN_ACCOUNT_LOCK_THRESHOLD, ADMIN_ACCOUNT_LOCK_MS, loginBucketLocked, nextFailureState } from "@/lib/admin/login-limit";
import { hashAdminToken } from "@/lib/admin/tokens";
import { adminAppUrl, isSameOriginMutation, requestMetadata, sendAdminEmail, writeAdminAudit } from "@/lib/admin/server";

const schema = z.object({ email: z.string().trim().email().max(254) });
const genericMessage = "If an admin account exists for that email, a sign-in code has been sent.";

async function bucket(key: string) {
  return prisma.adminLoginBucket.findUnique({ where: { keyHash: hashAdminToken(key) } });
}

async function recordAttempt(key: string, lockAccount: boolean, now: Date) {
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

export async function POST(request: Request) {
  if (!isSameOriginMutation(request)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const raw: unknown = await request.json().catch(() => null);
  const parsed = schema.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ message: genericMessage });

  const email = parsed.data.email.toLowerCase();
  const { ip } = await requestMetadata(request);
  const ipKey = `admin-otp-request:${email}:${ip ?? "unknown"}`;
  const accountKey = `admin-otp-account:${email}`;
  const now = new Date();
  try {
    const [ipBucket, accountBucket] = await Promise.all([bucket(ipKey), bucket(accountKey)]);
    if (!ipBucket || !loginBucketLocked(ipBucket.failedCount, ipBucket.windowStartedAt, ipBucket.lockedUntil, now)) {
      if (!accountBucket?.lockedUntil || accountBucket.lockedUntil <= now) {
        await Promise.all([recordAttempt(ipKey, false, now), recordAttempt(accountKey, true, now)]);
        const user = await prisma.user.findUnique({ where: { email }, select: { id: true, platformRole: true, adminControl: { select: { isDisabled: true } } } });
        if (user && ["SUPPORT", "ADMIN", "SUPERADMIN"].includes(user.platformRole) && !user.adminControl?.isDisabled) {
          const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
          const expiresAt = new Date(now.getTime() + 10 * 60 * 1000);
          await prisma.$transaction([
            prisma.adminEmailOtp.updateMany({ where: { userId: user.id, usedAt: null }, data: { usedAt: now } }),
            prisma.adminEmailOtp.create({ data: { userId: user.id, codeHash: hashAdminToken(`admin-email-otp:${user.id}:${code}`), expiresAt } }),
          ]);
          try {
            const loginUrl = adminAppUrl("/admin/login");
            await sendAdminEmail(email, "Your Sambhash AI admin sign-in code", `<p>Your one-time admin sign-in code is:</p><p style="font-size:28px;font-weight:bold;letter-spacing:8px">${code}</p><p>This code expires in 10 minutes and can only be used once.</p><p>If you did not request it, you can ignore this email.</p><p><a href="${loginUrl}">Open admin login</a></p>`);
            await writeAdminAudit({ adminId: user.id, action: "login_otp_sent", targetType: "admin_user", targetId: user.id, request });
          } catch (error) {
            console.error("[admin-otp] Email delivery failed:", error instanceof Error ? error.message : "Unknown Resend error.");
            await prisma.adminEmailOtp.updateMany({ where: { userId: user.id, usedAt: null }, data: { usedAt: new Date() } });
            await writeAdminAudit({ adminId: user.id, action: "login_otp_delivery_failed", targetType: "admin_user", targetId: user.id, request });
          }
        } else {
          await writeAdminAudit({ action: "login_otp_requested", targetType: "admin_user", metadata: { emailHash: hashAdminToken(email) }, request });
        }
      }
    }
  } catch (error) {
    console.error("[admin-otp] OTP request failed before delivery:", error instanceof Error ? error.name : "Unknown error.");
    // Keep both the response body and status generic to avoid account enumeration.
  }
  return NextResponse.json({ message: genericMessage });
}
