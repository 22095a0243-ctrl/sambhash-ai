import type { LeadStatusValue } from "@/lib/leads";

export type LeadRow = {
  id: string;
  name: string;
  phone: string;
  email: string | null;
  company: string | null;
  source: string | null;
  status: LeadStatusValue;
  createdAt: string;
  updatedAt: string;
};
