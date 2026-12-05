import { NextResponse } from "next/server";
import { z } from "zod";
import { getWorkspaceContext } from "@/lib/auth-workspace";
import { normalizeToE164 } from "@/lib/leads";
import { prisma } from "@/lib/prisma";

const importSchema = z.object({
  defaultCountryCode: z.string().regex(/^\+[1-9]\d{0,2}$/).default("+91"),
  rows: z.array(z.object({
    rowNumber: z.number().int().min(2).max(100000),
    name: z.string().trim().max(120).default(""),
    phone: z.string().trim().max(80).default(""),
    email: z.string().trim().max(254).default(""),
    company: z.string().trim().max(160).default(""),
    source: z.string().trim().max(120).default(""),
    notes: z.string().trim().max(5000).default(""),
    consentStatus: z.enum(["UNKNOWN", "CONSENTED", "REVOKED"]).default("UNKNOWN"),
  }).strict()).min(1).max(1000),
}).strict();

type ReportRow = { rowNumber: number; name: string; phone: string; result: "imported" | "duplicate" | "duplicate_in_file" | "invalid"; detail: string };

export async function POST(request: Request) {
  const context = await getWorkspaceContext();
  if (!context) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const json: unknown = await request.json().catch(() => null);
  const parsed = importSchema.safeParse(json);
  if (!parsed.success) return NextResponse.json({ error: "The import file is invalid or has more than 1,000 rows." }, { status: 400 });

  const seen = new Set<string>();
  const report = new Map<number, ReportRow>();
  const candidates: Array<{ rowNumber: number; name: string; phone: string; email: string | null; company: string | null; source: string | null; notes: string | null; consentStatus: "UNKNOWN" | "CONSENTED" | "REVOKED" }> = [];

  for (const row of parsed.data.rows) {
    const phone = normalizeToE164(row.phone, parsed.data.defaultCountryCode);
    if (!row.name || !phone || (row.email && !z.string().email().safeParse(row.email).success)) {
      report.set(row.rowNumber, { rowNumber: row.rowNumber, name: row.name, phone: phone ?? row.phone, result: "invalid", detail: !row.name ? "Name is required." : !phone ? "Phone must be a valid E.164 number or a recognizable local number." : "Email is invalid." });
      continue;
    }
    if (seen.has(phone)) {
      report.set(row.rowNumber, { rowNumber: row.rowNumber, name: row.name, phone, result: "duplicate_in_file", detail: "This phone number appears more than once in the CSV." });
      continue;
    }
    seen.add(phone);
    candidates.push({ rowNumber: row.rowNumber, name: row.name, phone, email: row.email || null, company: row.company || null, source: row.source || "CSV import", notes: row.notes || null, consentStatus: row.consentStatus });
  }

  const existing = new Set((await prisma.lead.findMany({
    where: { workspaceId: context.workspaceId, phone: { in: candidates.map((row) => row.phone) } },
    select: { phone: true },
  })).map((lead) => lead.phone));
  const insert = candidates.filter((row) => {
    if (!existing.has(row.phone)) return true;
    report.set(row.rowNumber, { rowNumber: row.rowNumber, name: row.name, phone: row.phone, result: "duplicate", detail: "A lead with this phone number already exists in the workspace." });
    return false;
  });

  if (insert.length) {
    const created = await prisma.lead.createManyAndReturn({
      data: insert.map((row) => ({ workspaceId: context.workspaceId, name: row.name, phone: row.phone, email: row.email, company: row.company, source: row.source, notes: row.notes, consentStatus: row.consentStatus, consentedAt: row.consentStatus === "CONSENTED" ? new Date() : null })),
      skipDuplicates: true,
      select: { id: true, phone: true },
    });
    const createdPhones = new Set(created.map((lead) => lead.phone));
    for (const row of insert) {
      if (createdPhones.has(row.phone)) {
        report.set(row.rowNumber, { rowNumber: row.rowNumber, name: row.name, phone: row.phone, result: "imported", detail: "Lead imported." });
      } else {
        report.set(row.rowNumber, { rowNumber: row.rowNumber, name: row.name, phone: row.phone, result: "duplicate", detail: "A lead with this phone number already exists in the workspace." });
      }
    }
    if (created.length) {
      await prisma.leadActivity.createMany({
        data: created.map((lead) => ({ workspaceId: context.workspaceId, leadId: lead.id, type: "IMPORTED" as const, summary: "Lead imported from a CSV file." })),
      });
    }
  }

  const rows = parsed.data.rows.map((row) => report.get(row.rowNumber) ?? {
    rowNumber: row.rowNumber,
    name: row.name,
    phone: row.phone,
    result: "invalid" as const,
    detail: "Could not import this row.",
  });
  const counts = {
    imported: rows.filter((row) => row.result === "imported").length,
    duplicate: rows.filter((row) => row.result === "duplicate").length,
    duplicateInFile: rows.filter((row) => row.result === "duplicate_in_file").length,
    invalid: rows.filter((row) => row.result === "invalid").length,
  };
  return NextResponse.json({ counts, rows }, { status: 200 });
}
