export type LeadStatus =
  | "New"
  | "Contacted"
  | "Interested"
  | "Qualified"
  | "Follow-Up"
  | "Converted"
  | "Lost";

export type LeadIntent = "Hot" | "Warm" | "Cold";

export type ActivityType = "note" | "call" | "whatsapp" | "status_change";

export interface UserProfile {
  id: string;
  full_name: string | null;
  company_name: string | null;
  phone: string | null;
  email: string | null;
}

export interface CrmLead {
  id: string;
  user_id: string;
  name: string;
  phone: string;
  email: string | null;
  company: string | null;
  status: LeadStatus;
  intent: LeadIntent;
  source: string;
  notes: string | null;
  last_contacted_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface CrmActivity {
  id: string;
  user_id: string;
  lead_id: string;
  type: ActivityType;
  summary: string;
  created_at: string;
}
