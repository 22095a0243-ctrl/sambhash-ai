import { redirect } from "next/navigation";
import ConversationWorkspace, { type ConversationRow } from "@/components/workspace/ConversationWorkspace";
import { getWorkspaceContext } from "@/lib/auth-workspace";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export default async function ConversationsPage() {
  const context = await getWorkspaceContext();
  if (!context) redirect("/auth/signin");
  const rows = await prisma.conversation.findMany({
    where: { workspaceId: context.workspaceId },
    orderBy: { startedAt: "desc" },
    take: 100,
    select: {
      id: true, summary: true, metadata: true, startedAt: true,
      lead: { select: { id: true, name: true, phone: true, email: true, company: true, source: true, status: true, consentStatus: true, notes: true } },
      agent: { select: { name: true } },
      campaign: { select: { name: true } },
      callAttempts: { orderBy: { createdAt: "desc" }, take: 1, select: { id: true, transcript: true, recordingUrl: true, durationSeconds: true, outcome: true, status: true, createdAt: true } },
    },
  });
  const conversations: ConversationRow[] = rows.map((row) => {
    const attempt = row.callAttempts[0] ?? null;
    const metadata = row.metadata && typeof row.metadata === "object" && !Array.isArray(row.metadata) ? row.metadata : {};
    const extractedFields = "extractedFields" in metadata && metadata.extractedFields && typeof metadata.extractedFields === "object" && !Array.isArray(metadata.extractedFields)
      ? Object.entries(metadata.extractedFields).map(([label, value]) => ({ label, value: typeof value === "string" || typeof value === "number" ? String(value) : "—" }))
      : [];
    return {
      id: row.id, summary: row.summary, startedAt: row.startedAt.toISOString(), agentName: row.agent.name,
      campaignName: row.campaign?.name ?? null, transcript: attempt?.transcript ?? null, recordingUrl: attempt?.recordingUrl ?? null,
      durationSeconds: attempt?.durationSeconds ?? 0, outcome: attempt?.outcome ?? null, status: attempt?.status ?? null,
      lead: { ...row.lead }, extractedFields,
    };
  });
  return <ConversationWorkspace initialConversations={conversations} />;
}
