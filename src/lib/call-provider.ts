import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";

export type ProviderCallInput = {
  attemptId: string;
  campaignId: string;
  leadId: string;
  phone: string;
  leadName: string;
  agentName: string;
  language: string;
  openingLine: string | null;
  instruction: string;
  transferRule: string | null;
  attemptNumber: number;
  idempotencyKey: string;
};

export type ProviderCallResult = { providerCallId: string; accepted: true };

export interface CallProvider {
  call(input: ProviderCallInput): Promise<ProviderCallResult>;
}

export class PlivoSubmissionUncertainError extends Error {
  constructor() { super("Plivo call submission result is unknown; the attempt was retained to prevent duplicate calls."); }
}

export function plivoIsConfigured() {
  return Boolean(process.env.PLIVO_AUTH_ID && process.env.PLIVO_AUTH_TOKEN && process.env.PLIVO_FROM_NUMBER && process.env.PLIVO_CALLBACK_SECRET && process.env.PLIVO_AUDIO_STREAM_URL?.startsWith("wss://") && process.env.APP_BASE_URL?.startsWith("https://"));
}

export function createPlivoCallbackToken(attemptId: string, secret = process.env.PLIVO_CALLBACK_SECRET ?? "") {
  if (!secret) throw new Error("PLIVO_CALLBACK_SECRET is required.");
  return createHmac("sha256", secret).update(attemptId).digest("hex");
}

export function verifyPlivoCallbackToken(attemptId: string, token: string | null, secret = process.env.PLIVO_CALLBACK_SECRET ?? "") {
  if (!secret || !token || !/^[a-f0-9]{64}$/i.test(token)) return false;
  const expected = Buffer.from(createPlivoCallbackToken(attemptId, secret), "hex");
  const provided = Buffer.from(token, "hex");
  return expected.length === provided.length && timingSafeEqual(expected, provided);
}

export function escapeXml(value: string) {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
}

export class PlivoCallProvider implements CallProvider {
  async call(input: ProviderCallInput): Promise<ProviderCallResult> {
    const authId = process.env.PLIVO_AUTH_ID;
    const authToken = process.env.PLIVO_AUTH_TOKEN;
    const from = process.env.PLIVO_FROM_NUMBER;
    const appUrl = process.env.APP_BASE_URL;
    const streamUrl = process.env.PLIVO_AUDIO_STREAM_URL;
    if (!authId || !authToken || !from || !appUrl || !process.env.PLIVO_CALLBACK_SECRET) {
      throw new Error("Configure Plivo credentials, caller ID, APP_BASE_URL and PLIVO_CALLBACK_SECRET.");
    }
    if (!streamUrl || !streamUrl.startsWith("wss://")) {
      throw new Error("Configure PLIVO_AUDIO_STREAM_URL with a secure WebSocket AI agent endpoint before starting calls.");
    }
    const callbackToken = createPlivoCallbackToken(input.attemptId);
    const callbackUrl = new URL("/api/webhooks/plivo/status", appUrl);
    callbackUrl.searchParams.set("attemptId", input.attemptId);
    callbackUrl.searchParams.set("token", callbackToken);
    const answerUrl = new URL("/api/webhooks/plivo/answer", appUrl);
    answerUrl.searchParams.set("attemptId", input.attemptId);
    answerUrl.searchParams.set("token", callbackToken);
    let response: Response;
    try {
      response = await fetch(`https://api.plivo.com/v1/Account/${encodeURIComponent(authId)}/Call/`, {
        method: "POST",
        headers: {
          Authorization: `Basic ${Buffer.from(`${authId}:${authToken}`).toString("base64")}`,
          "Content-Type": "application/json",
          "X-Idempotency-Key": input.idempotencyKey,
        },
        body: JSON.stringify({
          from,
          to: input.phone,
          answer_url: answerUrl.toString(),
          answer_method: "POST",
          ring_url: callbackUrl.toString(),
          ring_method: "POST",
          hangup_url: callbackUrl.toString(),
          hangup_method: "POST",
          time_limit: 3600,
        }),
        cache: "no-store",
      });
    } catch { throw new PlivoSubmissionUncertainError(); }
    const json: unknown = await response.json().catch(() => null);
    const result = z.object({ request_uuid: z.string().min(1), api_id: z.string().optional(), message: z.string().optional() }).safeParse(json);
    if (!response.ok && response.status < 500) throw new Error("Plivo rejected the outbound call request.");
    if (!response.ok || !result.success) throw new PlivoSubmissionUncertainError();
    return { providerCallId: result.data.request_uuid, accepted: true };
  }
}
