import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAdminApi } from "@/lib/admin/server";

const querySchema = z.object({ adminId: z.string().max(100).optional(), action: z.string().max(100).optional(), take: z.coerce.number().int().min(1).max(200).default(100) });

export async function GET(request: Request) {
  const auth = await requireAdminApi(["ADMIN", "SUPERADMIN"]);
  if ("response" in auth) return auth.response;
  const params = new URL(request.url).searchParams;
  const parsed = querySchema.safeParse({ adminId: params.get("adminId") || undefined, action: params.get("action") || undefined, take: params.get("take") || undefined });
  if (!parsed.success) return NextResponse.json({ error: "Invalid filters." }, { status: 400 });
  const entries = await prisma.adminAuditLog.findMany({
    where: { adminId: parsed.data.adminId, action: parsed.data.action ? { contains: parsed.data.action, mode: "insensitive" } : undefined },
    include: { admin: { select: { id: true, email: true, name: true, platformRole: true } } },
    orderBy: { createdAt: "desc" },
    take: parsed.data.take,
  });
  return NextResponse.json({ entries });
}
