import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdminApi } from "@/lib/admin/server";

function istStartOfPeriod(now: Date, period: "day" | "month") {
  const offset = 330 * 60 * 1000;
  const ist = new Date(now.getTime() + offset);
  const year = ist.getUTCFullYear();
  const month = ist.getUTCMonth();
  const date = period === "day" ? ist.getUTCDate() : 1;
  return new Date(Date.UTC(year, month, date) - offset);
}

export async function GET() {
  const auth = await requireAdminApi(["ADMIN", "SUPERADMIN"]);
  if ("response" in auth) return auth.response;
  const now = new Date();
  const [workspaces, users, callsToday, paid, failedPayments] = await Promise.all([
    prisma.workspace.count(),
    prisma.user.count(),
    prisma.callAttempt.count({ where: { createdAt: { gte: istStartOfPeriod(now, "day") } } }),
    prisma.paymentOrder.aggregate({ where: { status: "PAID", createdAt: { gte: istStartOfPeriod(now, "month") } }, _sum: { amountPaise: true } }),
    prisma.paymentOrder.count({ where: { status: "FAILED", createdAt: { gte: istStartOfPeriod(now, "month") } } }),
  ]);
  return NextResponse.json({ workspaces, users, callsToday, revenueThisMonthPaise: paid._sum.amountPaise ?? 0, failedPayments });
}
