import { redirect } from "next/navigation";
import AgentWorkspace from "@/components/workspace/AgentWorkspace";
import { getWorkspaceContext } from "@/lib/auth-workspace";
import { prisma } from "@/lib/prisma";

export default async function AgentsPage() {
  const context = await getWorkspaceContext();
  if (!context) redirect("/auth/signin");
  const agents = await prisma.agent.findMany({
    where: { workspaceId: context.workspaceId },
    orderBy: { updatedAt: "desc" },
    select: { id: true, name: true, language: true, voiceId: true, firstMessage: true, transferRule: true, status: true, createdAt: true, updatedAt: true, _count: { select: { campaigns: true } } },
  });
  return <AgentWorkspace initialAgents={agents.map((agent) => ({ ...agent, createdAt: agent.createdAt.toISOString(), updatedAt: agent.updatedAt.toISOString(), campaignCount: agent._count.campaigns }))} />;
}
