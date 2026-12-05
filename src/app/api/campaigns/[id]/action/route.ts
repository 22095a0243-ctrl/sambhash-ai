import { NextResponse } from "next/server";
import { z } from "zod";
import { getCampaignQueue } from "@/lib/campaign-queue";
import { plivoIsConfigured } from "@/lib/call-provider";
import { getWorkspaceContext } from "@/lib/auth-workspace";
import { prisma } from "@/lib/prisma";

const actionSchema = z.object({ action: z.enum(["start", "pause", "resume"]) });

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const context = await getWorkspaceContext();
  if (!context) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  const json: unknown = await request.json().catch(() => null);
  const parsed = actionSchema.safeParse(json);
  if (!parsed.success) return NextResponse.json({ error: "Invalid campaign action." }, { status: 400 });
  const campaign = await prisma.campaign.findFirst({ where: { id, workspaceId: context.workspaceId } });
  if (!campaign) return NextResponse.json({ error: "Campaign not found." }, { status: 404 });

  if (parsed.data.action === "pause") {
    const changed = await prisma.campaign.updateMany({ where: { id, workspaceId: context.workspaceId, status: "RUNNING" }, data: { status: "PAUSED" } });
    if (!changed.count) return NextResponse.json({ error: "Only a running campaign can be paused." }, { status: 409 });
    return NextResponse.json({ status: "PAUSED" });
  }

  const isResume = parsed.data.action === "resume";
  const expectedStatus = isResume ? "PAUSED" : campaign.status;
  if (!isResume && !["DRAFT", "SCHEDULED"].includes(campaign.status)) {
    return NextResponse.json({ error: "Only a draft campaign can be started. Use resume for a paused campaign." }, { status: 409 });
  }
  if (isResume && campaign.status !== "PAUSED") return NextResponse.json({ error: "Only a paused campaign can be resumed." }, { status: 409 });
  if (!campaign.leadListId) return NextResponse.json({ error: "Campaign has no lead list." }, { status: 400 });
  if (!plivoIsConfigured()) return NextResponse.json({ error: "Configure Plivo credentials, APP_BASE_URL (HTTPS), and PLIVO_AUDIO_STREAM_URL (WSS AI agent) before starting calls." }, { status: 503 });
  const wallet = await prisma.workspace.findFirst({ where: { id: context.workspaceId }, select: { creditBalance: true } });
  const minimumCallCredits = Number(process.env.CREDITS_PER_CALL_MINUTE ?? "1");
  if (!wallet || Number(wallet.creditBalance) < (Number.isFinite(minimumCallCredits) && minimumCallCredits > 0 ? minimumCallCredits : 1)) {
    return NextResponse.json({ error: "Add credits before starting or resuming this campaign." }, { status: 402 });
  }

  const eligibleCount = await prisma.lead.count({
    where: { workspaceId: context.workspaceId, consentStatus: "CONSENTED", doNotCall: false, status: { not: "DO_NOT_CALL" }, listMembership: { some: { leadListId: campaign.leadListId } } },
  });
  if (!eligibleCount) {
    await prisma.actionLog.create({ data: { workspaceId: context.workspaceId, action: "campaign.start_blocked_no_consent", input: { campaignId: id, leadListId: campaign.leadListId }, result: { eligibleCount: 0, actorUserId: context.userId } } });
    return NextResponse.json({ error: "This list has no leads with confirmed call consent. Add consented leads before starting." }, { status: 400 });
  }

  const changed = await prisma.campaign.updateMany({
    where: { id, workspaceId: context.workspaceId, status: expectedStatus },
    data: { status: "RUNNING", startedAt: campaign.startedAt ?? new Date(), completedAt: null },
  });
  if (!changed.count) return NextResponse.json({ error: "Campaign state changed. Refresh and try again." }, { status: 409 });

  try {
    const queue = getCampaignQueue();
    await queue.add("run-campaign", { campaignId: id }, { jobId: `campaign-${id}-${parsed.data.action}-${Date.now()}` });
  } catch {
    await prisma.campaign.updateMany({ where: { id, workspaceId: context.workspaceId, status: "RUNNING" }, data: { status: "PAUSED" } });
    return NextResponse.json({ error: "Campaign scheduler is unavailable. Confirm Redis is running and retry." }, { status: 503 });
  }
  return NextResponse.json({ status: "RUNNING" });
}
