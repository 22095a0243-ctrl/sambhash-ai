import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { ADMIN_SESSION_COOKIE, isSameOriginMutation, writeAdminAudit } from "@/lib/admin/server";
import { hashAdminToken, verifyAdminSessionToken, adminCookieOptions } from "@/lib/admin/tokens";

export async function POST(request: Request) {
  if (!isSameOriginMutation(request)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const jar = await cookies();
  const token = jar.get(ADMIN_SESSION_COOKIE)?.value;
  const claims = token ? verifyAdminSessionToken(token) : null;
  if (token && claims) {
    await prisma.adminSession.updateMany({ where: { tokenHash: hashAdminToken(token), revokedAt: null }, data: { revokedAt: new Date() } });
    await writeAdminAudit({ adminId: claims.sub, action: "logout", targetType: "admin_user", targetId: claims.sub, request });
  }
  const response = NextResponse.json({ ok: true });
  response.cookies.set(ADMIN_SESSION_COOKIE, "", { ...adminCookieOptions(0), expires: new Date(0) });
  response.cookies.set("admin_challenge", "", { ...adminCookieOptions(0), expires: new Date(0) });
  return response;
}
