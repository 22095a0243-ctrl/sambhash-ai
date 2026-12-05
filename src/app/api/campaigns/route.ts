import { NextResponse } from "next/server";
import { z } from "zod";
import { getWorkspaceContext } from "@/lib/auth-workspace";
import { shouldRetry } from "@/lib/campaign-scheduler";
import { prisma } from "@/lib/prisma";

const campaignSchema = z.object({
  name: z.string().trim().min(2).max(100),
  agentId: z.string().min(1).max(64),
  leadListId: z.string().min(1).max(64),
  callingStart: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  callingEnd: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  callingTimezone: z.string().min(1).max(80),
  callingDays: z.array(z.number().int().min(0).max(6)).min(1).max(7),
  concurrency: z.number().int().min(1).max(25),
  autoRetry: z.boolean(),
  maxAttempts: z.number().int().min(1).max(5),
}).strict();

const eligibleLeadFilter = (workspaceId: string, leadListId: string) => ({
  workspaceId,
  consentStatus: "CONSENTED" as const,
  doNotCall: false,
  status: { not: "DO_NOT_CALL" as const },
  listMembership: { some: { leadListId } },
});

export async function GET() {
  const context = await getWorkspaceContext();
  if (!context) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const campaigns = await prisma.campaign.findMany({
    where: { workspaceId: context.workspaceId },
    orderBy: { updatedAt: "desc" },
    select: {
      id: true, name: true, status: true, callingStart: true, callingEnd: true, callingTimezone: true,
      callingDays: true, concurrency: true, autoRetry: true, maxAttempts: true, createdAt: true, updatedAt: true,
      agent: { select: { id: true, name: true, status: true } },
      leadList: { select: { id: true, name: true } },
    },
  });
  const ids = campaigns.map((campaign) => campaign.id);
  const [attemptGroups, allAttempts] = ids.length ? await Promise.all([
    prisma.callAttempt.groupBy({ by: ["campaignId", "status"], where: { workspaceId: context.workspaceId, campaignId: { in: ids } }, _count: { _all: true } }),
    prisma.callAttempt.findMany({ where: { workspaceId: context.workspaceId, campaignId: { in: ids } }, orderBy: { attemptNumber: "desc" }, select: { campaignId: true, leadId: true, attemptNumber: true, status: true, outcome: true } }),
  ]) : [[], []];
  const progress = await Promise.all(campaigns.map(async (campaign) => ({
    id: campaign.id,
    targets: campaign.leadList ? await prisma.lead.count({ where: eligibleLeadFilter(context.workspaceId, campaign.leadList.id) }) : 0,
  })));
  const byId = new Map(progress.map((item) => [item.id, item.targets]));
  const groupedStatus = new Map<string, Record<string, number>>();
  for (const row of attemptGroups) groupedStatus.set(row.campaignId, { ...(groupedStatus.get(row.campaignId) ?? {}), [row.status]: row._count._all });
  const latestAttempts = new Map<string, (typeof allAttempts)[number]>();
  for (const attempt of allAttempts) {
    const key = `${attempt.campaignId}:${attempt.leadId}`;
    if (!latestAttempts.has(key)) latestAttempts.set(key, attempt);
  }
  const data = campaigns.map((campaign) => {
    const states = groupedStatus.get(campaign.id) ?? {};
    const latest = Array.from(latestAttempts.values()).filter((attempt) => attempt.campaignId === campaign.id);
    const outcomeCount = (outcome: string) => latest.filter((attempt) => attempt.outcome === outcome).length;
    return {
      ...campaign,
      progress: {
        targets: byId.get(campaign.id) ?? 0,
        attempts: Object.values(states).reduce((sum, value) => sum + value, 0),
        completed: latest.filter((attempt) => ["COMPLETED", "NO_ANSWER", "FAILED"].includes(attempt.status) && !shouldRetry(attempt.outcome, attempt.attemptNumber, campaign.autoRetry, campaign.maxAttempts)).length,
        interested: outcomeCount("Interested"),
        callBack: outcomeCount("Call back"),
        notInterested: outcomeCount("Not interested"),
        noAnswer: outcomeCount("No answer"),
      },
    };
  });
  return NextResponse.json({ campaigns: data });
}

export async function POST(request: Request) {
  const context = await getWorkspaceContext();
  if (!context) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const json: unknown = await request.json().catch(() => null);
  const parsed = campaignSchema.safeParse(json);
  if (!parsed.success) return NextResponse.json({ error: "Check the campaign name and scheduling settings." }, { status: 400 });
  const input = parsed.data;
  if (input.callingStart >= input.callingEnd) return NextResponse.json({ error: "The calling window must end after it starts." }, { status: 400 });
  try { new Intl.DateTimeFormat("en", { timeZone: input.callingTimezone }); }
  catch { return NextResponse.json({ error: "Choose a valid timezone." }, { status: 400 }); }

  const [agent, list] = await Promise.all([
    prisma.agent.findFirst({ where: { id: input.agentId, workspaceId: context.workspaceId, status: "ACTIVE" }, select: { id: true } }),
    prisma.leadList.findFirst({ where: { id: input.leadListId, workspaceId: context.workspaceId }, select: { id: true } }),
  ]);
  if (!agent) return NextResponse.json({ error: "Select an active AI employee in this workspace." }, { status: 400 });
  if (!list) return NextResponse.json({ error: "Select a lead list in this workspace." }, { status: 400 });
  const campaign = await prisma.campaign.create({
    data: {
      workspaceId: context.workspaceId,
      agentId: agent.id,
      leadListId: list.id,
      name: input.name,
      callingStart: input.callingStart,
      callingEnd: input.callingEnd,
      callingTimezone: input.callingTimezone,
      callingDays: Array.from(new Set(input.callingDays)),
      concurrency: input.concurrency,
      autoRetry: input.autoRetry,
      maxAttempts: input.maxAttempts,
      status: "DRAFT",
    },
    select: { id: true, name: true, status: true, callingStart: true, callingEnd: true, callingTimezone: true, callingDays: true, concurrency: true, autoRetry: true, maxAttempts: true, createdAt: true },
  });
  return NextResponse.json({ campaign }, { status: 201 });
}
