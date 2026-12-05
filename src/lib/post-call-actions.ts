import { createHmac, createSign } from "node:crypto";
import { z } from "zod";
import { prisma } from "@/lib/prisma";

type PostCallInput = {
  workspaceId: string;
  conversationId: string | null;
  callAttemptId: string;
  campaignId: string;
  lead: { id: string; name: string; phone: string; email: string | null; consentStatus: string; whatsappOptIn: boolean; doNotCall: boolean };
  outcome: string;
  summary: string | null;
  transcript: string | null;
  extractedFields: Record<string, string>;
};

function isUniqueError(error: unknown) {
  return typeof error === "object" && error !== null && "code" in error && error.code === "P2002";
}

async function auditedAction(input: PostCallInput, action: string, run: () => Promise<unknown>) {
  const idempotencyKey = `post-call:${input.callAttemptId}:${action}`;
  try {
    await prisma.actionLog.create({ data: {
      workspaceId: input.workspaceId, conversationId: input.conversationId, action, succeeded: false, idempotencyKey,
      input: { callAttemptId: input.callAttemptId, leadId: input.lead.id, outcome: input.outcome },
      result: { state: "started" },
    } });
  } catch (error) {
    if (isUniqueError(error)) return;
    throw error;
  }
  try {
    const result = await run();
    await prisma.actionLog.update({ where: { idempotencyKey }, data: { succeeded: true, result: result && typeof result === "object" ? JSON.parse(JSON.stringify(result)) : { result: String(result ?? "ok") } } });
  } catch (error) {
    const message = error instanceof Error ? error.message.slice(0, 500) : "Action failed";
    await prisma.actionLog.update({ where: { idempotencyKey }, data: { succeeded: false, result: { error: message } } });
  }
}

function toBase64Url(value: string | Buffer) {
  return Buffer.from(value).toString("base64url");
}

async function getGoogleAccessToken() {
  const email = process.env.GOOGLE_CALENDAR_SERVICE_ACCOUNT_EMAIL;
  const privateKey = process.env.GOOGLE_CALENDAR_SERVICE_ACCOUNT_PRIVATE_KEY?.replaceAll("\\n", "\n");
  if (!email || !privateKey) throw new Error("Google Calendar service account credentials are not configured.");
  const now = Math.floor(Date.now() / 1000);
  const header = toBase64Url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claims = toBase64Url(JSON.stringify({ iss: email, scope: "https://www.googleapis.com/auth/calendar.events", aud: "https://oauth2.googleapis.com/token", iat: now, exp: now + 3600 }));
  const unsigned = `${header}.${claims}`;
  const signature = createSign("RSA-SHA256").update(unsigned).sign(privateKey, "base64url");
  const assertion = `${unsigned}.${signature}`;
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion }), cache: "no-store",
  });
  const parsed = z.object({ access_token: z.string() }).safeParse(await response.json().catch(() => null));
  if (!response.ok || !parsed.success) throw new Error("Google Calendar authorization failed.");
  return parsed.data.access_token;
}

export async function runPostCallActions(input: PostCallInput) {
  const outcomeUrl = process.env.CALL_OUTCOME_WEBHOOK_URL;
  if (outcomeUrl) await auditedAction(input, "outgoing.call_outcome", async () => {
    const secret = process.env.CALL_OUTCOME_WEBHOOK_SECRET;
    if (!secret) throw new Error("CALL_OUTCOME_WEBHOOK_SECRET is required when an outcome webhook is configured.");
    const body = JSON.stringify({ event: "call.outcome", occurredAt: new Date().toISOString(), campaignId: input.campaignId, callAttemptId: input.callAttemptId, lead: { id: input.lead.id, name: input.lead.name, phone: input.lead.phone }, outcome: input.outcome, summary: input.summary, extractedFields: input.extractedFields });
    const signature = createHmac("sha256", secret).update(body).digest("hex");
    const response = await fetch(outcomeUrl, { method: "POST", headers: { "Content-Type": "application/json", "X-Sambhash-Signature": signature }, body, signal: AbortSignal.timeout(10_000) });
    if (!response.ok) throw new Error(`Outcome webhook returned HTTP ${response.status}.`);
    return { status: response.status };
  });

  const whatsappToken = process.env.WHATSAPP_ACCESS_TOKEN;
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  const templateName = process.env.WHATSAPP_TEMPLATE_NAME;
  const currentLead = input.lead.whatsappOptIn ? await prisma.lead.findFirst({ where: { id: input.lead.id, workspaceId: input.workspaceId }, select: { consentStatus: true, whatsappOptIn: true, doNotCall: true, status: true } }) : null;
  if (input.outcome !== "No answer" && whatsappToken && phoneNumberId && templateName && currentLead?.whatsappOptIn && currentLead.consentStatus === "CONSENTED" && !currentLead.doNotCall && currentLead.status !== "DO_NOT_CALL") await auditedAction(input, "outgoing.whatsapp_template", async () => {
    const graphVersion = process.env.WHATSAPP_GRAPH_VERSION ?? "v27.0";
    const response = await fetch(`https://graph.facebook.com/${encodeURIComponent(graphVersion)}/${encodeURIComponent(phoneNumberId)}/messages`, {
      method: "POST", headers: { Authorization: `Bearer ${whatsappToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({ messaging_product: "whatsapp", recipient_type: "individual", to: input.lead.phone, type: "template", template: { name: templateName, language: { code: process.env.WHATSAPP_TEMPLATE_LANGUAGE ?? "en_US" }, components: [{ type: "body", parameters: [{ type: "text", text: input.lead.name }, { type: "text", text: input.outcome }] }] } }),
      signal: AbortSignal.timeout(10_000), cache: "no-store",
    });
    const responseBody: unknown = await response.json().catch(() => null);
    if (!response.ok) throw new Error(`WhatsApp API returned HTTP ${response.status}.`);
    return responseBody;
  });

  const calendarId = process.env.GOOGLE_CALENDAR_ID;
  const startsAt = input.extractedFields.appointmentStart;
  const endsAt = input.extractedFields.appointmentEnd;
  if (calendarId && startsAt && endsAt && input.outcome === "Booked") await auditedAction(input, "outgoing.google_calendar_booking", async () => {
    const start = new Date(startsAt); const end = new Date(endsAt);
    if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime()) || end <= start) throw new Error("Appointment time fields are invalid.");
    const token = await getGoogleAccessToken();
    const response = await fetch(`https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events?sendUpdates=all`, {
      method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ summary: `Follow-up with ${input.lead.name}`, description: `Booked during a Sambhash AI call. Outcome: ${input.outcome}. Call attempt: ${input.callAttemptId}`, start: { dateTime: start.toISOString() }, end: { dateTime: end.toISOString() }, ...(input.lead.email ? { attendees: [{ email: input.lead.email }] } : {}), extendedProperties: { private: { callAttemptId: input.callAttemptId } } }),
      signal: AbortSignal.timeout(10_000), cache: "no-store",
    });
    const result: unknown = await response.json().catch(() => null);
    if (!response.ok) throw new Error(`Google Calendar returned HTTP ${response.status}.`);
    return result;
  });
}
