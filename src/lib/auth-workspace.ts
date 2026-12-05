import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";

export async function getWorkspaceContext() {
  const session = await auth();
  if (!session?.user?.id) return null;

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { id: true, workspaceId: true, role: true, adminControl: { select: { isDisabled: true, forcePasswordResetAt: true } } },
  });
  if (!user?.workspaceId || user.adminControl?.isDisabled || user.adminControl?.forcePasswordResetAt) return null;

  const workspaceControl = await prisma.adminWorkspaceControl.findUnique({ where: { workspaceId: user.workspaceId }, select: { suspendedAt: true } });
  if (workspaceControl?.suspendedAt) return null;

  return { userId: user.id, workspaceId: user.workspaceId, role: user.role };
}
