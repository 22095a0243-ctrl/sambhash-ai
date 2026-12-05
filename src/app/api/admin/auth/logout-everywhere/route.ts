import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { ADMIN_SESSION_COOKIE, isSameOriginMutation, requireAdminApi, writeAdminAudit } from "@/lib/admin/server";
import { adminCookieOptions } from "@/lib/admin/tokens";

export async function POST(request: Request) {
  if (!isSameOriginMutation(request)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const auth = await requireAdminApi();
  if ("response" in auth) return auth.response;
  const now = new Date();
  await prisma.adminSession.updateMany({ where: { userId: auth.context.userId, revokedAt: null }, data: { revokedAt: now } });
  await writeAdminAudit({ adminId: auth.context.userId, action: "logout_everywhere", targetType: "admin_user", targetId: auth.context.userId, request });
  const response = NextResponse.json({ ok: true });
  response.cookies.set(ADMIN_SESSION_COOKIE, "", { ...adminCookieOptions(0), expires: new Date(0) });
  return response;
}
