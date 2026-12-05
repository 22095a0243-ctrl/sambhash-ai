import { NextResponse } from "next/server";
import { z } from "zod";
import { getWorkspaceContext } from "@/lib/auth-workspace";
import { prisma } from "@/lib/prisma";

const noteSchema = z.object({ note: z.string().trim().min(1).max(5000) });

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const context = await getWorkspaceContext();
  if (!context) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  const json: unknown = await request.json().catch(() => null);
  const parsed = noteSchema.safeParse(json);
  if (!parsed.success) return NextResponse.json({ error: "Enter a note before saving." }, { status: 400 });
  const lead = await prisma.lead.findFirst({ where: { id, workspaceId: context.workspaceId }, select: { id: true } });
  if (!lead) return NextResponse.json({ error: "Lead not found." }, { status: 404 });
  const activity = await prisma.leadActivity.create({
    data: {
      workspaceId: context.workspaceId,
      leadId: lead.id,
      type: "NOTE_ADDED",
      summary: parsed.data.note,
      metadata: { userId: context.userId },
    },
  });
  return NextResponse.json({ activity }, { status: 201 });
}
