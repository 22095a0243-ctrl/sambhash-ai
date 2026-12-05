import { createHmac, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import type { AdminRole } from "./policy";

const claimsSchema = z.object({
  sub: z.string().min(1),
  sid: z.string().uuid(),
  role: z.enum(["SUPPORT", "ADMIN", "SUPERADMIN"]),
  exp: z.number().int().positive(),
});

const challengeSchema = z.object({
  sub: z.string().min(1),
  purpose: z.enum(["mfa", "setup"]),
  exp: z.number().int().positive(),
});

function secret() {
  const value = process.env.AUTH_SECRET;
  if (!value || value.length < 32) throw new Error("AUTH_SECRET must contain at least 32 characters.");
  return value;
}

function sign(value: string) {
  return createHmac("sha256", secret()).update(value).digest("base64url");
}

function encode(payload: object) {
  const serialized = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${serialized}.${sign(serialized)}`;
}

function decode<T>(token: string, schema: z.ZodType<T>): T | null {
  const [payload, signature, extra] = token.split(".");
  if (!payload || !signature || extra) return null;
  let expected: string;
  try { expected = sign(payload); } catch { return null; }
  const actualBuffer = Buffer.from(signature);
  const expectedBuffer = Buffer.from(expected);
  if (actualBuffer.length !== expectedBuffer.length || !timingSafeEqual(actualBuffer, expectedBuffer)) return null;
  try {
    const parsed = schema.safeParse(JSON.parse(Buffer.from(payload, "base64url").toString("utf8")));
    return parsed.success ? parsed.data : null;
  } catch { return null; }
}

export type AdminClaims = { sub: string; sid: string; role: AdminRole; exp: number };
export type AdminChallenge = { sub: string; purpose: "mfa" | "setup"; exp: number };

export function createAdminSessionToken(userId: string, role: AdminRole, expiresAt: Date) {
  const sessionId = randomUUID();
  const token = encode({ sub: userId, sid: sessionId, role, exp: Math.floor(expiresAt.getTime() / 1000) });
  return { sessionId, token };
}

export function verifyAdminSessionToken(token: string, now = Date.now()): AdminClaims | null {
  const claims = decode(token, claimsSchema);
  if (!claims || claims.exp * 1000 <= now) return null;
  return claims;
}

export function createAdminChallenge(userId: string, purpose: AdminChallenge["purpose"], expiresAt: Date) {
  return encode({ sub: userId, purpose, exp: Math.floor(expiresAt.getTime() / 1000) });
}

export function verifyAdminChallenge(token: string, now = Date.now()): AdminChallenge | null {
  const claims = decode(token, challengeSchema);
  if (!claims || claims.exp * 1000 <= now) return null;
  return claims;
}

export function hashAdminToken(value: string) {
  return createHmac("sha256", secret()).update(value).digest("hex");
}

export function createOpaqueToken() {
  return randomBytes(32).toString("base64url");
}

export function adminCookieOptions(maxAge: number) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict" as const,
    path: "/",
    maxAge,
  };
}
