import { NextResponse } from "next/server";
import { z } from "zod";
import { verifyPlivoCallbackToken } from "@/lib/call-provider";
import { finalizePlivoOutcome, PLIVO_OUTCOMES } from "@/lib/plivo-outcomes";
import { prisma } from "@/lib/prisma";

const schema = z.object({
  providerCallId: z.string().min(1).max(128).optional(),
  outcome: z.enum(PLIVO_OUTCOMES),
  durationSeconds: z.number().int().min(0).max(86_400),
  transcript: z.string().max(50_000).nullable().optional(),
  summary: z.string().max(5_000).nullable().optional(),
  recordingUrl: z.string().url().max(2048).nullable().optional(),
  extractedFields: z.record(z.string(), z.string().max(2_000)).default({}),
}).strict();

export async function POST(request: Request) {
  const url = new URL(request.url);
  const attemptId = url.searchParams.get("attemptId") ?? "";
  if (!attemptId || !verifyPlivoCallbackToken(attemptId, url.searchParams.get("token"))) return NextResponse.json({ error: "Invalid outcome callback." }, { status: 401 });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid call outcome payload." }, { status: 400 });
  const attempt = await prisma.callAttempt.findFirst({ where: { id: attemptId, provider: "plivo" }, select: { id: true } });
  if (!attempt) return NextResponse.json({ error: "Call attempt not found." }, { status: 404 });
  const result = await finalizePlivoOutcome({
    attemptId,
    outcome: parsed.data.outcome,
    durationSeconds: parsed.data.durationSeconds,
    transcript: parsed.data.transcript ?? null,
    summary: parsed.data.summary ?? null,
    recordingUrl: parsed.data.recordingUrl ?? null,
    extractedFields: parsed.data.extractedFields,
  });
  return NextResponse.json({ received: true, ...result });
}
