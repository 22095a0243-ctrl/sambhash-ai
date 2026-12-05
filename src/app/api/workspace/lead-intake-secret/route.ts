import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { hash } from "bcryptjs";
import { getWorkspaceContext } from "@/lib/auth-workspace";
import { prisma } from "@/lib/prisma";

export async function POST() {
  const context = await getWorkspaceContext();
  if (!context) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (context.role !== "OWNER" && context.role !== "ADMIN") {
    return NextResponse.json({ error: "Only workspace owners and admins can manage intake keys." }, { status: 403 });
  }

  const secret = randomBytes(32).toString("base64url");
  const secretHash = await hash(secret, 12);
  await prisma.workspace.update({
    where: { id: context.workspaceId },
    data: { leadIntakeSecretHash: secretHash },
  });
  return NextResponse.json({ secret });
}
