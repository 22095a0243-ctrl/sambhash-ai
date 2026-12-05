import { NextResponse } from "next/server";
import { z } from "zod";
import { getWorkspaceContext } from "@/lib/auth-workspace";
import { prisma } from "@/lib/prisma";

const statusSchema = z.object({ status: z.enum(["ACTIVE", "PAUSED", "ARCHIVED"]) });

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const context = await getWorkspaceContext();
  if (!context) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  const json: unknown = await request.json().catch(() => null);
  const parsed = statusSchema.safeParse(json);
  if (!parsed.success) return NextResponse.json({ error: "Invalid employee status." }, { status: 400 });
  const result = await prisma.agent.updateMany({ where: { id, workspaceId: context.workspaceId }, data: { status: parsed.data.status } });
  if (!result.count) return NextResponse.json({ error: "AI employee not found." }, { status: 404 });
  return NextResponse.json({ status: parsed.data.status });
}
