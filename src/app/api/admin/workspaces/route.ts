import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAdminApi } from "@/lib/admin/server";

const querySchema = z.object({ q: z.string().trim().max(100).optional(), take: z.coerce.number().int().min(1).max(100).default(50) });

export async function GET(request: Request) {
  const auth = await requireAdminApi(["SUPPORT", "ADMIN", "SUPERADMIN"]);
  if ("response" in auth) return auth.response;
  const params = new URL(request.url).searchParams;
  const parsed = querySchema.safeParse({ q: params.get("q") || undefined, take: params.get("take") || undefined });
  if (!parsed.success) return NextResponse.json({ error: "Invalid search." }, { status: 400 });
  const q = parsed.data.q;
  const workspaces = await prisma.workspace.findMany({
    where: q ? { OR: [{ name: { contains: q, mode: "insensitive" } }, { slug: { contains: q, mode: "insensitive" } }] } : undefined,
    include: {
      owner: { select: { id: true, name: true, email: true } },
      _count: { select: { users: true, leads: true, campaigns: true, callAttempts: true } },
      adminControl: { select: { suspendedAt: true, reason: true } },
    },
    orderBy: { createdAt: "desc" },
    take: parsed.data.take,
  });
  return NextResponse.json({ workspaces });
}
