import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { WorkspaceShell } from "@/components/workspace/WorkspaceShell";

export default async function WorkspaceLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const session = await auth();
  if (!session?.user?.id) redirect("/auth/signin");

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { name: true, email: true, workspace: { select: { id: true, name: true, creditBalance: true } } },
  });
  if (!user?.workspace) redirect("/auth/signin?error=workspace");

  const credits = new Intl.NumberFormat("en-IN", {
    style: "currency", currency: "INR", maximumFractionDigits: 2,
  }).format(Number(user.workspace.creditBalance));

  return <WorkspaceShell workspaceName={user.workspace.name} credits={credits} userName={user.name || "Workspace user"} email={user.email || ""}>{children}</WorkspaceShell>;
}
