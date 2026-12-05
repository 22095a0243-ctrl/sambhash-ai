import { randomUUID } from "node:crypto";
import { getCampaignQueue } from "@/lib/campaign-queue";
import { PlivoCallProvider, PlivoSubmissionUncertainError, type CallProvider, type ProviderCallResult } from "@/lib/call-provider";
import { isWithinCallingWindow, makeAttemptIdempotencyKey, nextAllowedCallTime, nextAttemptNumber, shouldRetry, type AttemptHistory } from "@/lib/campaign-scheduler";
import { prisma } from "@/lib/prisma";

const provider: CallProvider = new PlivoCallProvider();
const ACTIVE_ATTEMPT_STATES = ["QUEUED", "RINGING", "IN_PROGRESS"];

function creditRatePerMinute() {
  const configured = Number(process.env.CREDITS_PER_CALL_MINUTE ?? "1");
  return Number.isFinite(configured) && configured > 0 ? Math.round(configured * 10_000) / 10_000 : 1;
}

function isUniqueConstraint(error: unknown) {
  return typeof error === "object" && error !== null && "code" in error && error.code === "P2002";
}

async function enqueueCampaign(campaignId: string, delay: number, id: string) {
  const queue = getCampaignQueue();
  await queue.add("run-campaign", { campaignId }, {
    jobId: id.replaceAll(":", "_"),
    delay: Math.max(0, delay),
  });
}

async function scheduleWithinWindow(campaign: {
  id: string; callingTimezone: string; callingStart: string; callingEnd: string; callingDays: number[];
}) {
  const nextTime = nextAllowedCallTime(new Date(), campaign.callingTimezone, campaign.callingStart, campaign.callingEnd, campaign.callingDays);
  await enqueueCampaign(campaign.id, nextTime.getTime() - Date.now(), `window-${campaign.id}-${nextTime.getTime()}`);
}

async function runOneLead(campaign: {
  id: string; workspaceId: string; agentId: string; leadListId: string | null;
  autoRetry: boolean; maxAttempts: number; callingTimezone: string; callingStart: string;
  callingEnd: string; callingDays: number[];
  agent: { name: string; language: string; voiceId: string | null; firstMessage: string | null; systemPrompt: string; transferRule: string | null };
}, listedLeadId: string) {
  if (!campaign.leadListId || !isWithinCallingWindow(new Date(), campaign.callingTimezone, campaign.callingStart, campaign.callingEnd, campaign.callingDays)) return;
  const lead = await prisma.lead.findFirst({
    where: {
      id: listedLeadId,
      workspaceId: campaign.workspaceId,
      listMembership: { some: { leadListId: campaign.leadListId } },
    },
    select: { id: true, name: true, phone: true, status: true, consentStatus: true, doNotCall: true },
  });
  if (!lead) return;
  if (lead.doNotCall || lead.status === "DO_NOT_CALL" || lead.consentStatus !== "CONSENTED") {
    const idempotencyKey = `call-blocked:${campaign.id}:${lead.id}:${new Date().toISOString().slice(0, 10)}`;
    try {
      await prisma.actionLog.create({ data: { workspaceId: campaign.workspaceId, action: "call.blocked_by_consent_or_dnd", succeeded: true, idempotencyKey, input: { campaignId: campaign.id, leadId: lead.id }, result: { doNotCall: lead.doNotCall || lead.status === "DO_NOT_CALL", consentStatus: lead.consentStatus } } });
    } catch (error) { if (!isUniqueConstraint(error)) throw error; }
    return;
  }

  const recent = await prisma.callAttempt.findMany({
    where: { campaignId: campaign.id, leadId: lead.id },
    orderBy: { attemptNumber: "desc" },
    take: campaign.maxAttempts,
    select: { id: true, attemptNumber: true, status: true, outcome: true, updatedAt: true, provider: true },
  });
  const latest = recent[0];
  if (latest && latest.provider !== "plivo" && ACTIVE_ATTEMPT_STATES.includes(latest.status) && Date.now() - latest.updatedAt.getTime() > 5 * 60_000) {
    await prisma.callAttempt.update({ where: { id: latest.id }, data: { status: "FAILED", outcome: "Failed", endedAt: new Date() } });
    latest.status = "FAILED";
    latest.outcome = "Failed";
  }
  const history: AttemptHistory[] = recent.map(({ attemptNumber, status, outcome }) => ({ attemptNumber, status, outcome }));
  const attemptNumber = nextAttemptNumber(history, campaign.autoRetry, campaign.maxAttempts);
  if (!attemptNumber) return;

  const idempotencyKey = makeAttemptIdempotencyKey(campaign.id, lead.id, attemptNumber);
  let attemptId: string;
  try {
    const attempt = await prisma.callAttempt.create({
      data: {
        workspaceId: campaign.workspaceId,
        campaignId: campaign.id,
        leadId: lead.id,
        agentId: campaign.agentId,
        attemptNumber,
        status: "QUEUED",
        idempotencyKey,
      },
      select: { id: true },
    });
    attemptId = attempt.id;
  } catch (error) {
    if (isUniqueConstraint(error)) return;
    throw error;
  }

  const perMinute = creditRatePerMinute();
  const reserved = await prisma.$transaction(async (tx) => {
    const debit = await tx.workspace.updateMany({ where: { id: campaign.workspaceId, creditBalance: { gte: perMinute } }, data: { creditBalance: { decrement: perMinute } } });
    if (!debit.count) {
      await tx.campaign.updateMany({ where: { id: campaign.id, workspaceId: campaign.workspaceId, status: "RUNNING" }, data: { status: "PAUSED" } });
      return false;
    }
    const wallet = await tx.workspace.findUniqueOrThrow({ where: { id: campaign.workspaceId }, select: { creditBalance: true } });
    await tx.creditLedger.create({ data: {
      workspaceId: campaign.workspaceId, kind: "CALL_USAGE", amount: -perMinute, balanceAfter: wallet.creditBalance,
      description: "Reserved first call minute", callAttemptId: attemptId, idempotencyKey: `${idempotencyKey}:minute:1`,
      metadata: { campaignId: campaign.id, leadId: lead.id, minute: 1 },
    } });
    return true;
  });
  if (!reserved) {
    await prisma.callAttempt.delete({ where: { id: attemptId } });
    return;
  }

  const currentLead = await prisma.lead.findFirst({ where: { id: lead.id, workspaceId: campaign.workspaceId, listMembership: { some: { leadListId: campaign.leadListId } } }, select: { id: true, doNotCall: true, consentStatus: true, status: true } });
  if (!currentLead || currentLead.doNotCall || currentLead.status === "DO_NOT_CALL" || currentLead.consentStatus !== "CONSENTED") {
    const reason = !currentLead ? "Lead removed from campaign list" : currentLead.doNotCall || currentLead.status === "DO_NOT_CALL" ? "Do not call" : "Call consent revoked";
    await prisma.$transaction(async (tx) => {
      const wallet = await tx.workspace.update({ where: { id: campaign.workspaceId }, data: { creditBalance: { increment: perMinute } }, select: { creditBalance: true } });
      await tx.creditLedger.create({ data: { workspaceId: campaign.workspaceId, kind: "REFUND", amount: perMinute, balanceAfter: wallet.creditBalance, description: "Refunded call reservation after consent or DND recheck", callAttemptId: attemptId, idempotencyKey: `${idempotencyKey}:minute:refund`, metadata: { reason } } });
      await tx.callAttempt.update({ where: { id: attemptId }, data: { status: "CANCELLED", outcome: `Blocked: ${reason}`, endedAt: new Date(), costCredits: 0 } });
      await tx.actionLog.create({ data: { workspaceId: campaign.workspaceId, action: "call.blocked_before_dial", succeeded: true, idempotencyKey: `plivo-preflight-blocked:${attemptId}`, input: { leadId: lead.id, campaignId: campaign.id }, result: { reason } } });
    });
    return;
  }

  await prisma.callAttempt.update({ where: { id: attemptId }, data: { status: "IN_PROGRESS", provider: "plivo", startedAt: new Date() } });
  let result: ProviderCallResult;
  try {
    result = await provider.call({
      attemptId,
      campaignId: campaign.id,
      leadId: lead.id,
      phone: lead.phone,
      leadName: lead.name,
      agentName: campaign.agent.name,
      language: campaign.agent.language,
      openingLine: campaign.agent.firstMessage,
      instruction: campaign.agent.systemPrompt,
      transferRule: campaign.agent.transferRule,
      attemptNumber,
      idempotencyKey,
    });
  } catch (error) {
    if (error instanceof PlivoSubmissionUncertainError) {
      await prisma.actionLog.create({ data: { workspaceId: campaign.workspaceId, action: "plivo.call_submission_uncertain", succeeded: false, idempotencyKey: `plivo-call-uncertain:${attemptId}`, input: { campaignId: campaign.id, leadId: lead.id }, result: { retainedToAvoidDuplicateCall: true } } }).catch(() => undefined);
      return;
    }
    await prisma.$transaction(async (tx) => {
      const wallet = await tx.workspace.update({ where: { id: campaign.workspaceId }, data: { creditBalance: { increment: perMinute } }, select: { creditBalance: true } });
      await tx.creditLedger.create({ data: { workspaceId: campaign.workspaceId, kind: "REFUND", amount: perMinute, balanceAfter: wallet.creditBalance, description: "Refunded call reservation after provider rejected call", callAttemptId: attemptId, idempotencyKey: `${idempotencyKey}:minute:refund`, metadata: { campaignId: campaign.id, leadId: lead.id } } });
      await tx.callAttempt.update({ where: { id: attemptId }, data: { status: "FAILED", outcome: "Failed to start", endedAt: new Date(), costCredits: 0 } });
      await tx.actionLog.create({ data: { workspaceId: campaign.workspaceId, action: "plivo.call_start_failed", succeeded: true, idempotencyKey: `plivo-call-start-failed:${attemptId}`, input: { campaignId: campaign.id, leadId: lead.id }, result: { failed: true } } });
    });
    return;
  }
  await prisma.$transaction([
    prisma.callAttempt.update({ where: { id: attemptId }, data: { provider: "plivo", providerCallId: result.providerCallId, status: "IN_PROGRESS" } }),
    prisma.actionLog.create({ data: { workspaceId: campaign.workspaceId, action: "plivo.call_started", succeeded: true, idempotencyKey: `plivo-call-start:${attemptId}`, input: { campaignId: campaign.id, leadId: lead.id }, result: { providerCallId: result.providerCallId } } }),
  ]);
}

export async function runCampaign(campaignId: string) {
  const campaign = await prisma.campaign.findUnique({
    where: { id: campaignId },
    include: { agent: true },
  });
  if (!campaign || campaign.status !== "RUNNING" || !campaign.leadListId) return;

  const lockToken = randomUUID();
  const now = new Date();
  const lock = await prisma.campaign.updateMany({
    where: { id: campaign.id, workspaceId: campaign.workspaceId, status: "RUNNING", OR: [{ runnerLockToken: null }, { runnerLockUntil: { lt: now } }] },
    data: { runnerLockToken: lockToken, runnerLockUntil: new Date(now.getTime() + 5 * 60_000) },
  });
  if (!lock.count) {
    await enqueueCampaign(campaign.id, 30_000, `lockwait-${campaign.id}-${Date.now()}`);
    return;
  }

  const lockHeartbeat = setInterval(() => {
    void prisma.campaign.updateMany({
      where: { id: campaign.id, workspaceId: campaign.workspaceId, runnerLockToken: lockToken },
      data: { runnerLockUntil: new Date(Date.now() + 5 * 60_000) },
    }).catch(() => undefined);
  }, 60_000);

  try {
  const leads = await prisma.lead.findMany({
    where: {
      workspaceId: campaign.workspaceId,
      listMembership: { some: { leadListId: campaign.leadListId } },
    },
    orderBy: { createdAt: "asc" },
    select: { id: true },
  });
  if (leads.length === 0) {
    await prisma.campaign.updateMany({ where: { id: campaign.id, workspaceId: campaign.workspaceId, status: "RUNNING" }, data: { status: "COMPLETED", completedAt: new Date() } });
    return;
  }

  for (let offset = 0; offset < leads.length; offset += Math.max(1, campaign.concurrency)) {
    const current = await prisma.campaign.findFirst({ where: { id: campaign.id, workspaceId: campaign.workspaceId }, select: { status: true } });
    if (current?.status !== "RUNNING") return;
    if (!isWithinCallingWindow(new Date(), campaign.callingTimezone, campaign.callingStart, campaign.callingEnd, campaign.callingDays)) {
      await scheduleWithinWindow(campaign);
      return;
    }
    const batch = leads.slice(offset, offset + Math.max(1, campaign.concurrency));
    await Promise.all(batch.map((lead) => runOneLead(campaign, lead.id)));
  }

  const current = await prisma.campaign.findFirst({ where: { id: campaign.id, workspaceId: campaign.workspaceId }, select: { status: true } });
  if (current?.status !== "RUNNING") return;

  const attempts = await prisma.callAttempt.findMany({
    where: { campaignId: campaign.id, workspaceId: campaign.workspaceId, leadId: { in: leads.map((lead) => lead.id) } },
    orderBy: { attemptNumber: "desc" },
    select: { leadId: true, attemptNumber: true, status: true, outcome: true },
  });
  const latestByLead = new Map<string, AttemptHistory>();
  for (const attempt of attempts) {
    if (!latestByLead.has(attempt.leadId)) latestByLead.set(attempt.leadId, attempt);
  }
  const latest = Array.from(latestByLead.values());
  if (latest.some((attempt) => ACTIVE_ATTEMPT_STATES.includes(attempt.status))) return;
  const retryWaiting = latest.filter((attempt) => shouldRetry(attempt.outcome, attempt.attemptNumber, campaign.autoRetry, campaign.maxAttempts));
  if (retryWaiting.length > 0) {
    const nextAttempt = Math.min(...retryWaiting.map((attempt) => attempt.attemptNumber + 1));
    const configuredDelay = Number(process.env.CAMPAIGN_RETRY_DELAY_MS ?? "60000");
    const delay = Number.isFinite(configuredDelay) ? Math.max(1_000, configuredDelay) : 60_000;
    await enqueueCampaign(campaign.id, delay, `retry-${campaign.id}-${nextAttempt}`);
    return;
  }
  await prisma.campaign.updateMany({ where: { id: campaign.id, workspaceId: campaign.workspaceId, status: "RUNNING" }, data: { status: "COMPLETED", completedAt: new Date() } });
  } finally {
    clearInterval(lockHeartbeat);
    await prisma.campaign.updateMany({ where: { id: campaign.id, workspaceId: campaign.workspaceId, runnerLockToken: lockToken }, data: { runnerLockToken: null, runnerLockUntil: null } });
  }
}
