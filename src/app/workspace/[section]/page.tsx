import { notFound } from "next/navigation";
import { Blocks, Bot, CreditCard, ListTodo, MessageSquareText, Settings2, AudioLines } from "lucide-react";
import { getWorkspaceContext } from "@/lib/auth-workspace";
import { prisma } from "@/lib/prisma";
import LeadIntakeSecretManager from "@/components/workspace/LeadIntakeSecretManager";

const sections = {
  leads: { title: "Leads", description: "Manage contacts, consent, and your sales pipeline.", icon: ListTodo, model: "lead" },
  campaigns: { title: "Campaigns", description: "Build targeted outreach campaigns for your lead lists.", icon: AudioLines, model: "campaign" },
  agents: { title: "Agents", description: "Configure the voice agents that represent your business.", icon: Bot, model: "agent" },
  conversations: { title: "Conversations", description: "Review call attempts, outcomes, and conversation history.", icon: MessageSquareText, model: "call" },
  integrations: { title: "Integrations", description: "Connect the tools your team uses every day.", icon: Blocks, model: "empty" },
  billing: { title: "Billing", description: "Manage your credits and payment history.", icon: CreditCard, model: "empty" },
  settings: { title: "Settings", description: "Manage your workspace profile and preferences.", icon: Settings2, model: "empty" },
} as const;

type Props = { params: Promise<{ section: string }> };

export default async function WorkspaceSectionPage({ params }: Props) {
  const { section: slug } = await params;
  const section = sections[slug as keyof typeof sections];
  if (!section) notFound();
  const context = await getWorkspaceContext();
  if (!context) return null;
  const workspaceId = context.workspaceId;

  const Icon = section.icon;
  let count = 0;
  if (section.model === "lead") count = await prisma.lead.count({ where: { workspaceId } });
  if (section.model === "campaign") count = await prisma.campaign.count({ where: { workspaceId } });
  if (section.model === "agent") count = await prisma.agent.count({ where: { workspaceId } });
  if (section.model === "call") count = await prisma.callAttempt.count({ where: { workspaceId } });
  const integrationWorkspace = slug === "integrations"
    ? await prisma.workspace.findUnique({ where: { id: workspaceId }, select: { slug: true, leadIntakeSecretHash: true } })
    : null;

  return <><div className="flex items-start gap-4"><span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-indigo-50 text-indigo-700"><Icon className="h-5 w-5" /></span><div><p className="text-xs font-semibold uppercase tracking-[0.14em] text-indigo-600">Workspace</p><h1 className="mt-1 text-2xl font-bold tracking-tight">{section.title}</h1><p className="mt-1 text-sm text-slate-500">{section.description}</p></div></div>
    {slug === "integrations" && integrationWorkspace ? <LeadIntakeSecretManager configured={Boolean(integrationWorkspace.leadIntakeSecretHash)} canManage={context.role === "OWNER" || context.role === "ADMIN"} workspaceSlug={integrationWorkspace.slug} /> : <section className="mt-7 rounded-2xl border border-slate-200 bg-white"><div className="flex flex-col items-start justify-between gap-4 border-b border-slate-100 p-5 sm:flex-row sm:items-center"><div><h2 className="font-semibold">{section.title}</h2><p className="mt-1 text-xs text-slate-500">{section.model === "empty" ? "Your workspace settings are ready to configure." : `${count} ${section.title.toLowerCase()} in this workspace`}</p></div></div><div className="px-5 py-16 text-center"><Icon className="mx-auto h-8 w-8 text-slate-300"/><p className="mt-3 text-sm font-semibold">{count ? `You have ${count} ${section.title.toLowerCase()}` : `No ${section.title.toLowerCase()} yet`}</p><p className="mt-1 text-xs text-slate-500">{section.model === "empty" ? "Configuration controls will appear here." : `Your ${section.title.toLowerCase()} will appear here as you add them.`}</p></div></section>}
  </>;
}
