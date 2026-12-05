import { NextResponse } from "next/server";
import { z } from "zod";
import { getWorkspaceContext } from "@/lib/auth-workspace";
import { prisma } from "@/lib/prisma";

const agentSchema = z.object({
  name: z.string().trim().min(2).max(80),
  instruction: z.string().trim().min(10).max(5000),
  language: z.enum(["hi-IN", "en-IN", "ta-IN", "te-IN", "kn-IN", "ml-IN", "mr-IN"]),
  voiceId: z.string().trim().min(1).max(80),
  openingLine: z.string().trim().min(1).max(500),
  transferRule: z.string().trim().max(1000).default(""),
});

export async function GET() {
  const context = await getWorkspaceContext();
  if (!context) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const agents = await prisma.agent.findMany({
    where: { workspaceId: context.workspaceId },
    orderBy: { updatedAt: "desc" },
    select: { id: true, name: true, language: true, voiceId: true, status: true },
  });
  return NextResponse.json({ agents });
}

export async function POST(request: Request) {
  const context = await getWorkspaceContext();
  if (!context) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const json: unknown = await request.json().catch(() => null);
  const parsed = agentSchema.safeParse(json);
  if (!parsed.success) return NextResponse.json({ error: "Check the agent name, instruction, language, voice, and opening line." }, { status: 400 });
  const input = parsed.data;
  const systemPrompt = [
    input.instruction,
    `Speak in ${input.language}.`,
    input.transferRule ? `Transfer the call to a human when: ${input.transferRule}` : "Do not transfer unless a workspace rule requires human help.",
  ].join("\n\n");
  try {
    const agent = await prisma.agent.create({
      data: {
        workspaceId: context.workspaceId,
        name: input.name,
        systemPrompt,
        language: input.language,
        voiceId: input.voiceId,
        firstMessage: input.openingLine,
        transferRule: input.transferRule || null,
        status: "ACTIVE",
        settings: { instruction: input.instruction },
      },
    });
    return NextResponse.json({ agent }, { status: 201 });
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") {
      return NextResponse.json({ error: "An AI employee with that name already exists." }, { status: 409 });
    }
    return NextResponse.json({ error: "Could not create this AI employee." }, { status: 500 });
  }
}
