import { cookies, headers } from "next/headers";
import { notFound } from "next/navigation";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { canEnterAdmin, type AdminRole } from "./policy";
import { adminCookieOptions, createAdminSessionToken, hashAdminToken, verifyAdminSessionToken } from "./tokens";

export const ADMIN_SESSION_COOKIE = "admin_session";
export const ADMIN_CHALLENGE_COOKIE = "admin_challenge";

export type AdminContext = {
  userId: string;
  email: string;
  name: string | null;
  role: AdminRole;
  sessionId: string;
};

export async function getAdminContext() {
  const jar = await cookies();
  const token = jar.get(ADMIN_SESSION_COOKIE)?.value;
  if (!token) return null;
  const claims = verifyAdminSessionToken(token);
  if (!claims) return null;

  const session = await prisma.adminSession.findUnique({
    where: { tokenHash: hashAdminToken(token) },
    include: {
      user: {
        select: {
          id: true,
          email: true,
          name: true,
          platformRole: true,
          adminControl: { select: { isDisabled: true, forcePasswordResetAt: true } },
        },
      },
    },
  });
  if (!session || session.revokedAt || session.expiresAt <= new Date()) return null;
  const user = session.user;
  if (!canEnterAdmin(user.platformRole) || claims.role !== user.platformRole || claims.sub !== user.id || claims.sid !== session.id) return null;
  if (user.adminControl?.isDisabled || user.adminControl?.forcePasswordResetAt) return null;

  return { userId: user.id, email: user.email ?? "", name: user.name, role: user.platformRole, sessionId: session.id } satisfies AdminContext;
}

export async function requireAdminApi(allowedRoles?: readonly AdminRole[]) {
  const context = await getAdminContext();
  if (!context || (allowedRoles && !allowedRoles.includes(context.role))) {
    return { response: NextResponse.json({ error: "Not found" }, { status: 404 }) } as const;
  }
  return { context } as const;
}

export async function requireAdminPage(allowedRoles?: readonly AdminRole[]) {
  const context = await getAdminContext();
  if (!context || (allowedRoles && !allowedRoles.includes(context.role))) notFound();
  return context;
}

export async function requestMetadata(request?: Request) {
  const requestHeaders = request?.headers ?? await headers();
  const forwarded = requestHeaders.get("x-forwarded-for")?.split(",")[0]?.trim();
  return {
    ip: forwarded || requestHeaders.get("x-real-ip") || null,
    userAgent: requestHeaders.get("user-agent") || null,
  };
}

export function isSameOriginMutation(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  try { return new URL(origin).origin === new URL(request.url).origin; } catch { return false; }
}

export async function writeAdminAudit(input: {
  adminId?: string | null;
  action: string;
  targetType: string;
  targetId?: string | null;
  metadata?: Record<string, string | number | boolean | null>;
  request?: Request;
}) {
  const { ip, userAgent } = await requestMetadata(input.request);
  await prisma.adminAuditLog.create({
    data: {
      adminId: input.adminId ?? null,
      action: input.action,
      targetType: input.targetType,
      targetId: input.targetId ?? null,
      metadata: input.metadata ?? {},
      ip,
      userAgent,
    },
  });
}

export async function createAdminSession(user: { id: string; platformRole: AdminRole }, request: Request, body: object = { ok: true }) {
  const expiresAt = new Date(Date.now() + 8 * 60 * 60 * 1000);
  const { sessionId, token } = createAdminSessionToken(user.id, user.platformRole, expiresAt);
  const { ip, userAgent } = await requestMetadata(request);
  await prisma.adminSession.create({
    data: { id: sessionId, userId: user.id, tokenHash: hashAdminToken(token), expiresAt, ip, userAgent },
  });
  const response = NextResponse.json(body);
  response.cookies.set(ADMIN_SESSION_COOKIE, token, adminCookieOptions(8 * 60 * 60));
  response.cookies.delete(ADMIN_CHALLENGE_COOKIE);
  return response;
}

export async function sendAdminEmail(to: string, subject: string, html: string) {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.ADMIN_EMAIL_FROM;
  if (!apiKey || !from) throw new Error("Configure RESEND_API_KEY and ADMIN_EMAIL_FROM to send admin email.");
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from, to: [to], subject, html }),
    cache: "no-store",
  });
  if (!response.ok) {
    await response.body?.cancel();
    throw new Error(`Resend email request failed (HTTP ${response.status}).`);
  }
}

export function adminAppUrl(path: string) {
  const base = process.env.APP_BASE_URL;
  if (!base) throw new Error("APP_BASE_URL is required for admin email links.");
  return new URL(path, base).toString();
}
