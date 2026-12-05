import { NextResponse } from "next/server";
import { escapeXml, verifyPlivoCallbackToken } from "@/lib/call-provider";
import { prisma } from "@/lib/prisma";

function xml(body: string, status = 200) { return new NextResponse(`<?xml version="1.0" encoding="UTF-8"?><Response>${body}</Response>`, { status, headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "no-store" } }); }

export async function POST(_request: Request) {
  const request = _request;
  const url = new URL(request.url);
  const attemptId = url.searchParams.get("attemptId") ?? "";
  if (!attemptId || !verifyPlivoCallbackToken(attemptId, url.searchParams.get("token"))) return xml("<Speak>Call authorization failed.</Speak><Hangup/>", 401);
  const attempt = await prisma.callAttempt.findFirst({ where: { id: attemptId, provider: "plivo" }, include: { lead: true, agent: true } });
  if (!attempt || !["QUEUED", "RINGING", "IN_PROGRESS"].includes(attempt.status)) return xml("<Speak>This call is no longer active.</Speak><Hangup/>", 404);
  if (attempt.lead.workspaceId !== attempt.workspaceId || attempt.lead.doNotCall || attempt.lead.status === "DO_NOT_CALL" || attempt.lead.consentStatus !== "CONSENTED") {
    await prisma.$transaction(async (tx) => {
      const blocked = await tx.callAttempt.updateMany({ where: { id: attempt.id, outcome: null, status: { in: ["QUEUED", "RINGING", "IN_PROGRESS"] } }, data: { status: "CANCELLED", outcome: "Blocked by consent or DND check", endedAt: new Date(), costCredits: 0 } });
      if (blocked.count) {
        const rate = Number(process.env.CREDITS_PER_CALL_MINUTE ?? "1");
        const perMinute = Number.isFinite(rate) && rate > 0 ? Math.round(rate * 10_000) / 10_000 : 1;
        const wallet = await tx.workspace.update({ where: { id: attempt.workspaceId }, data: { creditBalance: { increment: perMinute } }, select: { creditBalance: true } });
        await tx.creditLedger.create({ data: { workspaceId: attempt.workspaceId, kind: "REFUND", amount: perMinute, balanceAfter: wallet.creditBalance, description: "Refunded call blocked by consent or DND recheck", callAttemptId: attempt.id, idempotencyKey: `${attempt.idempotencyKey}:minute:refund`, metadata: { consentStatus: attempt.lead.consentStatus, doNotCall: attempt.lead.doNotCall } } });
      }
      await tx.actionLog.create({ data: { workspaceId: attempt.workspaceId, action: "call.blocked_at_answer", succeeded: true, idempotencyKey: `plivo-answer-blocked:${attempt.id}`, input: { leadId: attempt.leadId }, result: { blocked: true } } }).catch(() => undefined);
    });
    return xml("<Speak>We cannot continue this call. Goodbye.</Speak><Hangup/>");
  }
  const configuredStream = process.env.PLIVO_AUDIO_STREAM_URL;
  if (!configuredStream?.startsWith("wss://")) return xml("<Speak>The voice agent is temporarily unavailable. Goodbye.</Speak><Hangup/>", 503);
  const appUrl = process.env.APP_BASE_URL;
  if (!appUrl) return xml("<Speak>The voice agent is temporarily unavailable. Goodbye.</Speak><Hangup/>", 503);
  const stream = new URL(configuredStream);
  stream.searchParams.set("attemptId", attempt.id);
  stream.searchParams.set("token", url.searchParams.get("token") ?? "");
  stream.searchParams.set("contextUrl", new URL(`/api/voice/context/${encodeURIComponent(attempt.id)}?token=${encodeURIComponent(url.searchParams.get("token") ?? "")}`, appUrl).toString());
  stream.searchParams.set("outcomeUrl", new URL(`/api/webhooks/plivo/outcome?attemptId=${encodeURIComponent(attempt.id)}&token=${encodeURIComponent(url.searchParams.get("token") ?? "")}`, appUrl).toString());
  return xml(`<Stream bidirectional="true" keepCallAlive="true" contentType="audio/x-mulaw;rate=8000">${escapeXml(stream.toString())}</Stream>`);
}
