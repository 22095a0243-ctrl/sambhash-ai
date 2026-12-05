import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { adminAppUrl, isSameOriginMutation, sendAdminEmail, writeAdminAudit } from "@/lib/admin/server";
import { createOpaqueToken, hashAdminToken } from "@/lib/admin/tokens";

const schema = z.object({ email: z.string().trim().email().max(254) });
const genericMessage = "If an eligible staff account exists, a reset link has been sent.";

export async function POST(request: Request) {
  if (!isSameOriginMutation(request)) return NextResponse.json({ message: genericMessage }, { status: 404 });
  const raw: unknown = await request.json().catch(() => null);
  const parsed = schema.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ message: genericMessage });
  const email = parsed.data.email.toLowerCase();
  const user = await prisma.user.findUnique({ where: { email } });
  if (user) {
    const token = createOpaqueToken();
    const expiresAt = new Date(Date.now() + 60 * 60 * 1000);
    await prisma.adminPasswordReset.create({ data: { userId: user.id, tokenHash: hashAdminToken(token), expiresAt } });
    const isStaff = ["SUPPORT", "ADMIN", "SUPERADMIN"].includes(user.platformRole);
    if (isStaff) await writeAdminAudit({ adminId: user.id, action: "password_reset_requested", targetType: "admin_user", targetId: user.id, request });
    try {
      const url = isStaff ? adminAppUrl(`/admin/reset/${encodeURIComponent(token)}`) : adminAppUrl(`/reset-password?token=${encodeURIComponent(token)}`);
      await sendAdminEmail(email, isStaff ? "Reset your SambhashAI admin password" : "Reset your SambhashAI password", `<p>Use this one-time link within 60 minutes to reset your password:</p><p><a href="${url}">Reset password</a></p>`);
    } catch {
      // Keep the response generic and avoid disclosing account existence or email configuration.
    }
  }
  return NextResponse.json({ message: genericMessage });
}
