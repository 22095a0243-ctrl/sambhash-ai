# SambhashAI Supabase architecture

## Entity relationship map

```mermaid
erDiagram
  AUTH_USERS ||--|| PROFILES : profile
  AUTH_USERS ||--o{ ORGANIZATION_MEMBERS : joins
  ORGANIZATIONS ||--o{ ORGANIZATION_MEMBERS : contains
  ORGANIZATIONS ||--o{ ORGANIZATION_INVITATIONS : invites
  AUTH_USERS ||--o{ PLATFORM_ADMINS : allowlisted
  ORGANIZATIONS ||--|| CREDIT_ACCOUNTS : wallet
  CREDIT_ACCOUNTS ||--o{ CREDIT_TRANSACTIONS : ledger
  ORGANIZATIONS ||--o{ CONTACTS : owns
  CONTACTS ||--o{ CONTACT_GROUP_MEMBERS : grouped
  CONTACT_GROUPS ||--o{ CONTACT_GROUP_MEMBERS : contains
  ORGANIZATIONS ||--o{ CRM_LEADS : owns
  CRM_LEADS ||--o{ CRM_ACTIVITIES : records
  ORGANIZATIONS ||--o{ AI_AGENTS : configures
  ORGANIZATIONS ||--o{ CAMPAIGNS : runs
  AI_AGENTS ||--o{ CAMPAIGNS : powers
  CAMPAIGNS ||--o{ CAMPAIGN_CONTACTS : targets
  CONTACTS ||--o{ CAMPAIGN_CONTACTS : receives
  CAMPAIGN_CONTACTS ||--o{ CALLS : attempts
  CALLS ||--o{ CALL_EVENTS : emits
  CALLS ||--o| CALL_TRANSCRIPTS : transcribed
  CALLS ||--o| CALL_RECORDINGS : recorded
  ORGANIZATIONS ||--o{ PAYMENT_ORDERS : purchases
  PAYMENT_ORDERS ||--o{ PAYMENT_EVENTS : verified
  ORGANIZATIONS ||--o{ IMPORT_JOBS : imports
  IMPORT_JOBS ||--o{ IMPORT_ERRORS : reports
  ORGANIZATIONS ||--o{ NOTIFICATIONS : receives
  ORGANIZATIONS ||--o{ INTEGRATION_ACCOUNTS : connects
  ORGANIZATIONS ||--o{ AUDIT_LOGS : audits
  ORGANIZATIONS ||--o{ SUPPORT_TICKETS : requests
  SUPPORT_TICKETS ||--o{ SUPPORT_MESSAGES : contains
  PLATFORM_ADMINS ||--o{ PLATFORM_ANNOUNCEMENTS : publishes
```

`auth.users` is the identity source. `profiles` stores user-facing attributes. `platform_admins` is a separate platform allowlist and is never inferred from organization membership. `organization_members` carries tenant roles. CRM, campaign, call, import, billing, and integration rows carry `organization_id` so RLS can scope them directly.

Existing `crm_leads` and `crm_activities` remain in place and gain a nullable `organization_id` during backfill. After a live data audit confirms every row has a matching organization, a later migration can make these columns non-null. No data-removing constraint is included in this foundation migration.

## Authorization boundary

- Browser clients use the Supabase anon key and the signed-in user's session only.
- RLS authorization helpers are `SECURITY DEFINER` with a fixed search path. They return booleans and do not expose membership rows.
- Tenant reads require active membership in an active organization. Write policies additionally restrict roles.
- `platform_admins` has RLS enabled and no direct client policy. Server routes verify platform authorization before using a server-only database credential.
- Organization membership changes and platform announcement administration are server-controlled. Customer support tickets and replies are tenant-scoped.
- Payment, credit-ledger, provider webhook, call-state, and audit writes are reserved for trusted server processes. Payment confirmation must be signature-verified before crediting.
- Credit balances use four decimal places for per-second usage. `consume_credits` locks by idempotency key and atomically deducts only when funds are sufficient; `credit_verified_payment` credits only an already verified matching payment event; `admin_adjust_credits` is platform-admin-only, records the administrator and reason, and writes an immutable audit row.
- `admin_set_organization_status` and `admin_set_pricing` are server-checked, reasoned or referenced operations that write audit records. Suspending or closing an organization makes tenant authorization helpers return false.
- Contact imports upload to a private organization folder and complete through `complete_contact_import`, which rechecks phone/email shape, handles duplicates atomically, and stores invalid row details under the job. Campaign draft creation also rechecks consent and Do Not Call status before adding targets.
- Recording object keys use organization-scoped prefixes in private buckets. An application endpoint checks membership before minting a short-lived signed URL.

The database migration is a foundation, not a complete commercial application. Server routes still need rate limits, input validation, webhook signature verification, secure secret storage, and authorization checks before provider or billing operations.

## Migration and backfill sequence

1. Take a database backup and inspect the target project's actual schema, extensions, RLS policies, and row counts.
2. Apply `migrations/20261204000100_multitenant_platform_foundation.sql` to a staging copy first. It creates new tables, retains existing CRM tables and rows, seeds one organization and zero-balance account per existing user, assigns old CRM rows to that user's organization, and replaces the old user-only CRM policies after the ownership backfill.
3. Review owner membership and row mapping counts. Resolve any CRM rows whose `user_id` has no matching `auth.users` row before tightening nullability.
4. Deploy application code that writes `organization_id` and routes access through organization membership. Keep legacy user-scoped behavior available during rollout.
5. In a later reviewed migration, validate all legacy rows, add non-null tenant constraints, then remove obsolete per-user policies only after application queries have moved to tenant ownership.
6. Review and apply the private storage buckets and policies in the foundation migration. It stops if any reserved bucket already exists, so current data and policies can be inspected first. Do not enable live calling or payments until provider credentials, consent checks, webhook signature validation, and amount/currency matching are configured.

This migration has not been applied to any database. It assumes the current `profiles`, `crm_leads`, and `crm_activities` tables from `supabase/schema.sql` exist; the live project must be inspected before execution.

## Rollback guidance

This is a non-destructive migration and intentionally has no automatic `down` script. Before applying, take a restorable backup and test rollback on staging. If application code must return to the prior CRM version, restore the original user-scoped policies from `supabase/schema.sql` as part of the rollback; the new tenant policies require `organization_id`. Do not drop the new schema automatically: migrated CRM rows now rely on `organization_id`, and a drop could lose ownership mappings or new customer data. A DBA should export/verify new records, restore legacy ownership semantics, and then remove objects in dependency order only under a separately approved rollback plan. The original `profiles`, `crm_leads`, and `crm_activities` tables and rows are not dropped by this migration.
