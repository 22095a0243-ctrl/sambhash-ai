import { prisma } from "@/lib/prisma";
import { getCampaignQueue } from "@/lib/campaign-queue";
import { runPostCallActions } from "@/lib/post-call-actions";

export const PLIVO_OUTCOMES = ["Interested", "Call back", "Not interested", "Booked", "No answer"] as const;
export type PlivoOutcome = (typeof PLIVO_OUTCOMES)[number];

type CompleteInput = {
  attemptId: string;
  outcome: PlivoOutcome;
  durationSeconds: number;
  transcript: string | null;
  summary: string | null;
  recordingUrl: string | null;
  extractedFields: Record<string, string>;
};

function creditRatePerMinute() {
  const configured = Number(process.env.CREDITS_PER_CALL_MINUTE ?? "1");
  return Number.isFinite(configured) && configured > 0 ? Math.round(configured * 10_000) / 10_000 : 1;
}

export async function finalizePlivoOutcome(input: CompleteInput) {
  const attempt = await prisma.callAttempt.findFirst({
    where: { id: input.attemptId, provider: "plivo" },
    include: { lead: true, campaign: { select: { id: true, status: true } } },
  });
  if (!attempt) return { finalized: false, reason: "not_found" as const };
  if (attempt.outcome) return { finalized: false, reason: "already_finalized" as const };
  const nextLeadStatus = input.outcome === "Interested" ? "INTERESTED"
    : input.outcome === "Call back" ? "CALL_BACK"
    : input.outcome === "Not interested" ? "LOST"
    : input.outcome === "Booked" ? "BOOKED" : null;
  const isNoAnswer = input.outcome === "No answer";
  const perMinute = creditRatePerMinute();
  const billedMinutes = input.durationSeconds > 0 ? Math.ceil(input.durationSeconds / 60) : 0;
  const targetCost = Math.round(billedMinutes * perMinute * 10_000) / 10_000;

  const conversationIdResult = await prisma.$transaction(async (tx) => {
    const claimed = await tx.callAttempt.updateMany({
      where: { id: attempt.id, workspaceId: attempt.workspaceId, outcome: null, status: { in: ["QUEUED", "RINGING", "IN_PROGRESS", "COMPLETED", "NO_ANSWER", "BUSY"] } },
      data: { outcome: input.outcome, status: isNoAnswer ? "NO_ANSWER" : "COMPLETED", endedAt: new Date(), durationSeconds: input.durationSeconds, transcript: input.transcript, recordingUrl: input.recordingUrl },
    });
    if (!claimed.count) return false;

    let conversationId: string | null = null;
    if (!isNoAnswer) {
      const conversation = await tx.conversation.create({ data: {
        workspaceId: attempt.workspaceId, leadId: attempt.leadId, agentId: attempt.agentId, campaignId: attempt.campaignId,
        summary: input.summary, metadata: { extractedFields: input.extractedFields, outcome: input.outcome },
      }, select: { id: true } });
      conversationId = conversation.id;
    }

    let chargedCost = perMinute;
    if (targetCost < perMinute) {
      const refund = perMinute - targetCost;
      const wallet = await tx.workspace.update({ where: { id: attempt.workspaceId }, data: { creditBalance: { increment: refund } }, select: { creditBalance: true } });
      await tx.creditLedger.create({ data: {
        workspaceId: attempt.workspaceId, kind: "REFUND", amount: refund, balanceAfter: wallet.creditBalance,
        description: "Unused call minute reservation", callAttemptId: attempt.id, idempotencyKey: `${attempt.idempotencyKey}:minute:refund`,
        metadata: { campaignId: attempt.campaignId, leadId: attempt.leadId },
      } });
      chargedCost = targetCost;
    } else if (targetCost > perMinute) {
      const additional = targetCost - perMinute;
      const wallet = await tx.workspace.update({ where: { id: attempt.workspaceId }, data: { creditBalance: { decrement: additional } }, select: { creditBalance: true } });
      for (let minute = 2; minute <= billedMinutes; minute++) {
        await tx.creditLedger.create({ data: {
          workspaceId: attempt.workspaceId, kind: "CALL_USAGE", amount: -perMinute,
          balanceAfter: Number(wallet.creditBalance) + (billedMinutes - minute) * perMinute,
          description: `Call usage minute ${minute}`, callAttemptId: attempt.id, idempotencyKey: `${attempt.idempotencyKey}:minute:${minute}`,
          metadata: { campaignId: attempt.campaignId, leadId: attempt.leadId, minute },
        } });
      }
      chargedCost = targetCost;
    }
    await tx.callAttempt.update({ where: { id: attempt.id }, data: { conversationId, costCredits: chargedCost } });
    const wallet = await tx.workspace.findUniqueOrThrow({ where: { id: attempt.workspaceId }, select: { creditBalance: true } });
    if (Number(wallet.creditBalance) < perMinute) {
      await tx.campaign.updateMany({ where: { id: attempt.campaignId, workspaceId: attempt.workspaceId, status: "RUNNING" }, data: { status: "PAUSED" } });
    }
    if (nextLeadStatus) {
      await tx.lead.updateMany({ where: { id: attempt.leadId, workspaceId: attempt.workspaceId, doNotCall: false, status: { not: "DO_NOT_CALL" } }, data: { status: nextLeadStatus } });
    }
    await tx.actionLog.create({ data: {
      workspaceId: attempt.workspaceId, conversationId, action: "plivo.call_outcome_received", succeeded: true,
      idempotencyKey: `plivo-outcome:${attempt.id}`, input: { providerCallId: attempt.providerCallId },
      result: { outcome: input.outcome, durationSeconds: input.durationSeconds },
    } });
    return conversationId;
  });

  if (conversationIdResult === false) return { finalized: false, reason: "already_finalized" as const };
  await runPostCallActions({
    workspaceId: attempt.workspaceId, conversationId: conversationIdResult, callAttemptId: attempt.id, campaignId: attempt.campaignId,
    lead: { id: attempt.lead.id, name: attempt.lead.name, phone: attempt.lead.phone, email: attempt.lead.email, consentStatus: attempt.lead.consentStatus, whatsappOptIn: attempt.lead.whatsappOptIn, doNotCall: attempt.lead.doNotCall },
    outcome: input.outcome, summary: input.summary, transcript: input.transcript, extractedFields: input.extractedFields,
  });
  if (attempt.campaign.status === "RUNNING") {
    const queue = getCampaignQueue();
    await queue.add("run-campaign", { campaignId: attempt.campaignId }, { jobId: `plivo-outcome-${attempt.id}` });
  }
  return { finalized: true };
}
