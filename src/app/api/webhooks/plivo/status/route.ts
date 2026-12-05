import { NextResponse } from "next/server";
import { verifyPlivoCallbackToken } from "@/lib/call-provider";
import { finalizePlivoOutcome } from "@/lib/plivo-outcomes";
import { prisma } from "@/lib/prisma";

export async function POST(request: Request) {
  const url = new URL(request.url);
  const attemptId = url.searchParams.get("attemptId") ?? "";
  if (!attemptId || !verifyPlivoCallbackToken(attemptId, url.searchParams.get("token"))) return NextResponse.json({ error: "Invalid call callback." }, { status: 401 });
  const attempt = await prisma.callAttempt.findFirst({ where: { id: attemptId, provider: "plivo" }, select: { id: true, providerCallId: true, status: true, outcome: true } });
  if (!attempt) return NextResponse.json({ error: "Call attempt not found." }, { status: 404 });
  const form = await request.formData().catch(() => null);
  const callStatus = String(form?.get("CallStatus") ?? "").toLowerCase();
  const callUuid = String(form?.get("CallUUID") ?? "");
  const requestUuid = String(form?.get("RequestUUID") ?? "");
  const callbackIds = [callUuid, requestUuid].filter(Boolean);
  if (attempt.providerCallId && callbackIds.length > 0 && !callbackIds.includes(attempt.providerCallId)) return NextResponse.json({ error: "Call reference mismatch." }, { status: 401 });
  const duration = Number(form?.get("Duration") ?? form?.get("BillDuration") ?? 0);
  const durationSeconds = Number.isFinite(duration) ? Math.min(86_400, Math.max(0, Math.floor(duration))) : 0;
  const recording = String(form?.get("RecordUrl") ?? "");
  const recordingUrl = recording.startsWith("https://") ? recording : null;
  if (["ringing", "in-progress"].includes(callStatus) && !attempt.outcome) {
    await prisma.callAttempt.updateMany({ where: { id: attempt.id, outcome: null, status: { in: ["QUEUED", "RINGING", "IN_PROGRESS"] } }, data: { status: callStatus === "ringing" ? "RINGING" : "IN_PROGRESS", providerCallId: callUuid || requestUuid || undefined, ...(recordingUrl ? { recordingUrl } : {}) } });
  } else if (["no-answer", "busy", "failed", "cancel"].includes(callStatus) && !attempt.outcome) {
    await finalizePlivoOutcome({ attemptId, outcome: "No answer", durationSeconds, transcript: null, summary: "The called number did not answer.", recordingUrl, extractedFields: {} });
  } else if (callStatus === "completed" && !attempt.outcome) {
    await prisma.callAttempt.updateMany({ where: { id: attempt.id, outcome: null, status: { in: ["QUEUED", "RINGING", "IN_PROGRESS"] } }, data: { status: "IN_PROGRESS", endedAt: new Date(), durationSeconds, providerCallId: callUuid || requestUuid || undefined, ...(recordingUrl ? { recordingUrl } : {}) } });
  }
  return NextResponse.json({ received: true });
}
