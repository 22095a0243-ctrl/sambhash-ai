import { NextResponse } from "next/server";
import { verifyPlivoCallbackToken } from "@/lib/call-provider";
import { prisma } from "@/lib/prisma";

export async function GET(request: Request, { params }: { params: Promise<{ attemptId: string }> }) {
  const { attemptId } = await params;
  const token = new URL(request.url).searchParams.get("token");
  if (!verifyPlivoCallbackToken(attemptId, token)) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  const attempt = await prisma.callAttempt.findFirst({ where: { id: attemptId, provider: "plivo", status: { in: ["QUEUED", "RINGING", "IN_PROGRESS"] } }, include: { lead: true, agent: true } });
  if (!attempt || attempt.lead.workspaceId !== attempt.workspaceId || attempt.lead.doNotCall || attempt.lead.status === "DO_NOT_CALL" || attempt.lead.consentStatus !== "CONSENTED") return NextResponse.json({ error: "Call is blocked or no longer active." }, { status: 403 });
  return NextResponse.json({
    attemptId: attempt.id,
    lead: { id: attempt.leadId, name: attempt.lead.name, phone: attempt.lead.phone, email: attempt.lead.email },
    agent: { name: attempt.agent.name, language: attempt.agent.language, voiceId: attempt.agent.voiceId, openingLine: attempt.agent.firstMessage, instruction: attempt.agent.systemPrompt, transferRule: attempt.agent.transferRule },
    rules: { doNotCall: attempt.lead.doNotCall, consentStatus: attempt.lead.consentStatus },
  }, { headers: { "Cache-Control": "no-store" } });
}
