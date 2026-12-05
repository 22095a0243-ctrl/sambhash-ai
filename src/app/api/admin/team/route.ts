import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { adminAppUrl, isSameOriginMutation, requireAdminApi, sendAdminEmail, writeAdminAudit } from "@/lib/admin/server";
import { createOpaqueToken, hashAdminToken } from "@/lib/admin/tokens";

const inviteSchema = z.object({ email: z.string().trim().email().max(254), role: z.enum(["SUPPORT", "ADMIN"]) });

export async function GET() {
  const auth = await requireAdminApi(["SUPERADMIN"]);
  if ("response" in auth) return auth.response;
  const users = await prisma.user.findMany({
    where: { platformRole: { in: ["SUPPORT", "ADMIN", "SUPERADMIN"] } },
    select: { id: true, name: true, email: true, platformRole: true, createdAt: true, adminControl: { select: { isDisabled: true } } },
    orderBy: [{ platformRole: "desc" }, { email: "asc" }],
  });
  return NextResponse.json({ users });
}

export async function POST(request: Request) {
  if (!isSameOriginMutation(request)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const auth = await requireAdminApi(["SUPERADMIN"]);
  if ("response" in auth) return auth.response;
  const raw: unknown = await request.json().catch(() => null);
  const parsed = inviteSchema.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ error: "Enter a valid staff email and role." }, { status: 400 });
  const email = parsed.data.email.toLowerCase();
  if (await prisma.user.findUnique({ where: { email }, select: { id: true } })) return NextResponse.json({ error: "That email already has an account. Admin invites are for new staff accounts." }, { status: 409 });

  const token = createOpaqueToken();
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
  const invite = await prisma.adminInvite.create({
    data: { email, role: parsed.data.role, tokenHash: hashAdminToken(token), invitedById: auth.context.userId, expiresAt },
  });
  try {
    const link = adminAppUrl(`/admin/invite/${encodeURIComponent(token)}`);
    await sendAdminEmail(email, "You are invited to SambhashAI administration", `<p>A platform SUPERADMIN invited you as ${parsed.data.role}.</p><p><a href="${link}">Accept your one-time invitation</a></p><p>This link expires in 24 hours.</p>`);
  } catch {
    await prisma.adminInvite.delete({ where: { id: invite.id } });
    return NextResponse.json({ error: "Invite could not be sent. Check the admin email configuration." }, { status: 503 });
  }
  await writeAdminAudit({ adminId: auth.context.userId, action: "admin_invited", targetType: "admin_invite", targetId: invite.id, metadata: { email, role: parsed.data.role }, request });
  return NextResponse.json({ ok: true }, { status: 201 });
}
