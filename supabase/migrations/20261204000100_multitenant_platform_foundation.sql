-- SambhashAI multi-tenant foundation.
-- Forward-only and additive: preserves existing profiles, CRM leads, and activities.
-- Review against the target project's current schema before applying.

begin;

create extension if not exists pgcrypto;

create table if not exists public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  status text not null default 'active' check (status in ('pending', 'active', 'suspended', 'closed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.organization_members (
  organization_id uuid not null references public.organizations(id) on delete restrict,
  user_id uuid not null references auth.users(id) on delete restrict,
  role text not null check (role in ('organization_owner', 'organization_admin', 'manager', 'agent', 'billing_manager')),
  status text not null default 'active' check (status in ('invited', 'active', 'suspended', 'removed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (organization_id, user_id)
);
create index if not exists organization_members_user_idx on public.organization_members(user_id, status);

create table if not exists public.organization_invitations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete restrict,
  email text not null,
  role text not null check (role in ('organization_admin', 'manager', 'agent', 'billing_manager')),
  token_hash text not null unique,
  invited_by uuid not null references auth.users(id) on delete restrict,
  expires_at timestamptz not null,
  accepted_at timestamptz,
  created_at timestamptz not null default now(),
  unique (organization_id, email)
);

create table if not exists public.platform_admins (
  user_id uuid primary key references auth.users(id) on delete restrict,
  role text not null default 'super_admin' check (role in ('super_admin', 'platform_support')),
  granted_by uuid references auth.users(id) on delete restrict,
  created_at timestamptz not null default now()
);

-- Keep the existing profiles table and its data. Add a canonical profile alias
-- only if the existing installation does not already have one.
alter table public.profiles add column if not exists updated_at timestamptz not null default now();
alter table public.crm_leads add column if not exists organization_id uuid references public.organizations(id) on delete restrict;
alter table public.crm_activities add column if not exists organization_id uuid references public.organizations(id) on delete restrict;
create unique index if not exists crm_leads_org_id_id_idx on public.crm_leads(organization_id, id);
alter table public.crm_leads drop constraint if exists crm_leads_status_check;
alter table public.crm_leads add constraint crm_leads_status_check
  check (status in ('New','Contacted','Interested','Qualified','Follow-Up','Converted','Lost'));

create table if not exists public.credit_accounts (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null unique references public.organizations(id) on delete restrict,
  balance numeric(16,4) not null default 0 check (balance >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.pricing_rules (
  id uuid primary key default gen_random_uuid(),
  tier text not null check (tier in ('basic', 'standard', 'premium')),
  rate_per_minute numeric(10,4) not null check (rate_per_minute >= 0),
  minimum_recharge numeric(14,2) not null default 0 check (minimum_recharge >= 0),
  currency text not null default 'INR' check (currency = 'INR'),
  effective_from timestamptz not null default now(),
  effective_to timestamptz,
  configured_by uuid references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  check (effective_to is null or effective_to > effective_from),
  unique (tier, effective_from)
);

create table if not exists public.credit_transactions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete restrict,
  account_id uuid not null references public.credit_accounts(id) on delete restrict,
  kind text not null check (kind in ('recharge', 'usage', 'promotional', 'adjustment', 'refund')),
  amount numeric(16,4) not null check (amount <> 0),
  balance_after numeric(16,4) not null check (balance_after >= 0),
  idempotency_key text not null unique,
  reference text,
  reason text,
  rate_snapshot numeric(10,4),
  actor_user_id uuid references auth.users(id) on delete restrict,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists credit_transactions_org_created_idx on public.credit_transactions(organization_id, created_at desc);

create table if not exists public.payment_orders (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete restrict,
  provider text not null,
  provider_order_id text,
  amount numeric(14,2) not null check (amount > 0),
  currency text not null default 'INR' check (currency = 'INR'),
  status text not null default 'created' check (status in ('created', 'pending', 'paid', 'failed', 'cancelled', 'refunded')),
  idempotency_key text not null unique,
  created_by uuid references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (provider, provider_order_id)
);

create table if not exists public.payment_events (
  id uuid primary key default gen_random_uuid(),
  payment_order_id uuid references public.payment_orders(id) on delete restrict,
  provider text not null,
  provider_event_id text not null,
  event_type text not null,
  signature_verified boolean not null default false,
  amount numeric(14,2) not null,
  currency text not null default 'INR' check (currency = 'INR'),
  payload jsonb not null default '{}'::jsonb,
  processed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (provider, provider_event_id)
);

-- CRM entities. Existing crm_leads and crm_activities are extended in place below.
create table if not exists public.contacts (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete restrict,
  name text not null,
  phone text not null,
  email text,
  company text,
  location text,
  lead_status text not null default 'New' check (lead_status in ('New', 'Contacted', 'Interested', 'Follow-up', 'Qualified', 'Converted', 'Lost')),
  tags text[] not null default '{}',
  custom_fields jsonb not null default '{}'::jsonb,
  notes text,
  do_not_call boolean not null default false,
  consent_status text not null default 'unknown' check (consent_status in ('unknown', 'consented', 'withdrawn')),
  consent_recorded_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (phone ~ '^\+91[6-9][0-9]{9}$'),
  unique (organization_id, id)
);
create index if not exists contacts_org_created_idx on public.contacts(organization_id, created_at desc);
create index if not exists contacts_org_phone_idx on public.contacts(organization_id, phone);
create unique index if not exists contacts_org_phone_unique_idx on public.contacts(organization_id, phone);

create table if not exists public.contact_groups (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete restrict,
  name text not null,
  description text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, name),
  unique (organization_id, id)
);
create table if not exists public.contact_group_members (
  organization_id uuid not null references public.organizations(id) on delete restrict,
  group_id uuid not null,
  contact_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (group_id, contact_id),
  foreign key (organization_id, group_id) references public.contact_groups(organization_id, id) on delete cascade,
  foreign key (organization_id, contact_id) references public.contacts(organization_id, id) on delete cascade
);

create table if not exists public.custom_field_definitions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete restrict,
  entity text not null check (entity in ('contact', 'lead')),
  field_key text not null,
  label text not null,
  field_type text not null check (field_type in ('text', 'number', 'date', 'boolean', 'select')),
  options jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  unique (organization_id, entity, field_key)
);

create table if not exists public.follow_up_tasks (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete restrict,
  contact_id uuid,
  lead_id uuid references public.crm_leads(id) on delete set null,
  assigned_to uuid references auth.users(id) on delete set null,
  title text not null,
  notes text,
  due_at timestamptz,
  status text not null default 'open' check (status in ('open', 'completed', 'cancelled')),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (contact_id is not null or lead_id is not null),
  foreign key (organization_id, contact_id) references public.contacts(organization_id, id) on delete restrict,
  foreign key (organization_id, lead_id) references public.crm_leads(organization_id, id) on delete restrict
);

create table if not exists public.ai_agents (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete restrict,
  name text not null,
  description text,
  provider text not null default 'unconfigured',
  provider_agent_ref text,
  voice text,
  language text,
  greeting text,
  system_instructions text,
  business_context text,
  objectives jsonb not null default '[]'::jsonb,
  closing_message text,
  status text not null default 'draft' check (status in ('draft', 'active', 'archived')),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, id)
);

create table if not exists public.campaigns (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete restrict,
  agent_id uuid,
  name text not null,
  status text not null default 'draft' check (status in ('draft', 'scheduled', 'queued', 'running', 'paused', 'completed', 'cancelled', 'failed')),
  language text,
  script text,
  scheduled_at timestamptz,
  started_at timestamptz,
  completed_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, id),
  foreign key (organization_id, agent_id) references public.ai_agents(organization_id, id) on delete restrict
);
create index if not exists campaigns_org_status_idx on public.campaigns(organization_id, status, created_at desc);

create table if not exists public.campaign_contacts (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete restrict,
  campaign_id uuid not null,
  contact_id uuid not null,
  status text not null default 'pending' check (status in ('pending', 'initiated', 'answered', 'unanswered', 'busy', 'failed', 'completed', 'skipped')),
  provider_call_id text,
  idempotency_key text not null unique,
  consent_checked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (campaign_id, contact_id),
  unique (organization_id, id),
  foreign key (organization_id, campaign_id) references public.campaigns(organization_id, id) on delete restrict,
  foreign key (organization_id, contact_id) references public.contacts(organization_id, id) on delete restrict
);

create table if not exists public.calls (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete restrict,
  campaign_id uuid references public.campaigns(id) on delete set null,
  campaign_contact_id uuid references public.campaign_contacts(id) on delete set null,
  contact_id uuid references public.contacts(id) on delete set null,
  agent_id uuid references public.ai_agents(id) on delete set null,
  provider text not null,
  provider_call_id text,
  idempotency_key text not null unique,
  status text not null default 'queued' check (status in ('queued', 'initiated', 'answered', 'unanswered', 'busy', 'failed', 'completed', 'cancelled')),
  outcome text,
  duration_seconds integer not null default 0 check (duration_seconds >= 0),
  billable_seconds integer not null default 0 check (billable_seconds >= 0),
  credits_consumed numeric(16,4) not null default 0 check (credits_consumed >= 0),
  rate_snapshot numeric(10,4),
  started_at timestamptz,
  ended_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (provider, provider_call_id)
);
create index if not exists calls_org_created_idx on public.calls(organization_id, created_at desc);

create table if not exists public.call_events (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete restrict,
  call_id uuid not null references public.calls(id) on delete restrict,
  provider_event_id text not null,
  event_type text not null,
  payload jsonb not null default '{}'::jsonb,
  received_at timestamptz not null default now(),
  unique (call_id, provider_event_id)
);
create table if not exists public.call_transcripts (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete restrict,
  call_id uuid not null unique references public.calls(id) on delete restrict,
  transcript jsonb not null,
  summary text,
  customer_intent text,
  follow_up_recommendations jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);
create table if not exists public.call_recordings (
  
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete restrict,
  call_id uuid not null unique references public.calls(id) on delete restrict,
  storage_bucket text not null default 'call-recordings',
  storage_path text not null,
  retention_until timestamptz,
  created_at timestamptz not null default now(),
  unique (storage_bucket, storage_path)
);
create table if not exists public.call_analytics (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete restrict,
  campaign_id uuid references public.campaigns(id) on delete cascade,
  period_start timestamptz not null,
  period_end timestamptz not null,
  metrics jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  check (period_end > period_start),
  unique (organization_id, campaign_id, period_start, period_end)
);

create table if not exists public.import_jobs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete restrict,
  created_by uuid references auth.users(id) on delete set null,
  storage_bucket text not null default 'contact-imports',
  storage_path text not null,
  file_name text not null,
  status text not null default 'uploaded' check (status in ('uploaded', 'mapping', 'validated', 'processing', 'completed', 'failed', 'cancelled')),
  total_rows integer not null default 0 check (total_rows >= 0),
  imported_rows integer not null default 0 check (imported_rows >= 0),
  error_rows integer not null default 0 check (error_rows >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (storage_bucket, storage_path)
);
create table if not exists public.import_errors (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete restrict,
  import_job_id uuid not null references public.import_jobs(id) on delete cascade,
  row_number integer not null check (row_number > 0),
  row_data jsonb not null default '{}'::jsonb,
  error_message text not null,
  created_at timestamptz not null default now(),
  unique (import_job_id, row_number)
);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete restrict,
  user_id uuid references auth.users(id) on delete cascade,
  kind text not null,
  title text not null,
  body text not null,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create table if not exists public.notification_preferences (
  organization_id uuid not null references public.organizations(id) on delete restrict,
  user_id uuid not null references auth.users(id) on delete cascade,
  preferences jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (organization_id, user_id)
);
create table if not exists public.integration_accounts (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete restrict,
  provider text not null,
  external_account_ref text,
  secret_reference text not null,
  status text not null default 'connected' check (status in ('connected', 'disabled', 'error')),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, provider, external_account_ref)
);
create table if not exists public.webhook_events (
  id uuid primary key default gen_random_uuid(),
  source text not null,
  event_id text not null,
  event_type text not null,
  signature_verified boolean not null default false,
  payload jsonb not null default '{}'::jsonb,
  status text not null default 'received' check (status in ('received', 'processing', 'processed', 'failed', 'ignored')),
  received_at timestamptz not null default now(),
  processed_at timestamptz,
  unique (source, event_id)
);
create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid references public.organizations(id) on delete restrict,
  actor_user_id uuid references auth.users(id) on delete set null,
  actor_platform_role text,
  action text not null,
  target_type text,
  target_id uuid,
  reason text,
  request_id text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists audit_logs_org_created_idx on public.audit_logs(organization_id, created_at desc);
create unique index if not exists audit_logs_request_id_unique_idx on public.audit_logs(request_id) where request_id is not null;

create table if not exists public.platform_announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  body text not null,
  kind text not null check (kind in ('maintenance', 'feature', 'service_update', 'important')),
  status text not null default 'draft' check (status in ('draft', 'published', 'archived')),
  starts_at timestamptz,
  ends_at timestamptz,
  created_by uuid references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at is null or starts_at is null or ends_at > starts_at)
);

create table if not exists public.support_tickets (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete restrict,
  opened_by uuid not null references auth.users(id) on delete restrict,
  subject text not null,
  status text not null default 'open' check (status in ('open', 'in_progress', 'waiting_customer', 'resolved', 'closed')),
  priority text not null default 'normal' check (priority in ('low', 'normal', 'high', 'urgent')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, id)
);
create table if not exists public.support_messages (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null,
  organization_id uuid not null references public.organizations(id) on delete restrict,
  author_user_id uuid references auth.users(id) on delete set null,
  author_is_platform boolean not null default false,
  body text not null,
  created_at timestamptz not null default now(),
  foreign key (organization_id, ticket_id) references public.support_tickets(organization_id, id) on delete restrict
);

-- Add tenant ownership without replacing existing CRM rows.
alter table public.crm_leads add column if not exists organization_id uuid references public.organizations(id) on delete restrict;
alter table public.crm_activities add column if not exists organization_id uuid references public.organizations(id) on delete restrict;

-- Migrate every current auth user into a starter organization only where the
-- user has no membership. Slugs are stable and collision-safe.
insert into public.organizations (name, slug)
select coalesce(nullif(btrim(p.company_name), ''), nullif(btrim(p.full_name), ''), 'Workspace') || ' Workspace',
       'legacy-' || replace(u.id::text, '-', '')
from auth.users u
left join public.profiles p on p.id = u.id
where not exists (select 1 from public.organization_members m where m.user_id = u.id)
on conflict (slug) do nothing;

insert into public.organization_members (organization_id, user_id, role, status)
select o.id, u.id, 'organization_owner', 'active'
from auth.users u
join public.organizations o on o.slug = 'legacy-' || replace(u.id::text, '-', '')
where not exists (
  select 1 from public.organization_members m where m.organization_id = o.id and m.user_id = u.id
)
on conflict (organization_id, user_id) do nothing;

insert into public.credit_accounts (organization_id, balance)
select o.id, 0
from public.organizations o
join public.organization_members m on m.organization_id = o.id
where o.slug like 'legacy-%'
on conflict (organization_id) do nothing;

update public.crm_leads l
set organization_id = m.organization_id
from public.organization_members m
where l.organization_id is null and l.user_id = m.user_id;

update public.crm_activities a
set organization_id = l.organization_id
from public.crm_leads l
where a.organization_id is null and a.lead_id = l.id;

alter table public.crm_activities
  add constraint crm_activities_org_lead_fk
  foreign key (organization_id, lead_id)
  references public.crm_leads(organization_id, id) on delete cascade;

create index if not exists crm_leads_org_created_idx on public.crm_leads(organization_id, created_at desc);
create index if not exists crm_activities_org_created_idx on public.crm_activities(organization_id, created_at desc);

-- Secure authorization helpers. They expose only booleans and run with a fixed
-- search path. The platform allowlist has no direct authenticated-user policy.
create or replace function public.is_platform_admin()
returns boolean language sql stable security definer
set search_path = public, pg_temp
as $$ select exists (select 1 from public.platform_admins p where p.user_id = auth.uid() and p.role = 'super_admin') $$;

create or replace function public.has_org_role(p_organization_id uuid, p_roles text[] default null)
returns boolean language sql stable security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.organization_members m
    join public.organizations o on o.id = m.organization_id
    where m.organization_id = p_organization_id
      and m.user_id = auth.uid()
      and m.status = 'active'
      and o.status = 'active'
      and (p_roles is null or m.role = any(p_roles))
  )
$$;

revoke all on function public.is_platform_admin() from public, anon;
revoke all on function public.has_org_role(uuid, text[]) from public, anon;
grant execute on function public.is_platform_admin() to authenticated;
grant execute on function public.has_org_role(uuid, text[]) to authenticated;

create or replace function public.platform_admin_overview()
returns jsonb language plpgsql stable security definer
set search_path = public, pg_temp
as $$
begin
  if not public.is_platform_admin() then
    raise exception 'Platform administrator access required' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'registered_customers', (select count(*) from public.profiles p where not exists (select 1 from public.platform_admins a where a.user_id = p.id)),
    'active_customers', (select count(*) from public.organizations where status = 'active'),
    'suspended_customers', (select count(*) from public.organizations where status = 'suspended'),
    'organizations', (select count(*) from public.organizations),
    'total_calls', (select count(*) from public.calls),
    'total_call_minutes', (select coalesce(sum(duration_seconds), 0)::numeric / 60 from public.calls),
    'revenue_inr', (select coalesce(sum(amount), 0) from public.payment_orders where status = 'paid'),
    'credits_sold', (select coalesce(sum(abs(amount)), 0) from public.credit_transactions where kind = 'recharge'),
    'credits_consumed', (select coalesce(sum(abs(amount)), 0) from public.credit_transactions where kind = 'usage'),
    'successful_calls', (select count(*) from public.calls where status = 'completed'),
    'failed_calls', (select count(*) from public.calls where status = 'failed')
  );
end;
$$;
revoke all on function public.platform_admin_overview() from public, anon;
grant execute on function public.platform_admin_overview() to authenticated;

create or replace function public.platform_admin_customers(p_search text default null, p_limit integer default 100, p_offset integer default 0)
returns jsonb language plpgsql stable security definer
set search_path = public, pg_temp
as $$
declare v_customers jsonb; v_total bigint;
begin
  if not public.is_platform_admin() then raise exception 'Platform administrator access required' using errcode = '42501'; end if;
  if p_limit < 1 or p_limit > 250 or p_offset < 0 then raise exception 'Invalid pagination' using errcode = '22023'; end if;
  select count(*) into v_total from public.organizations o
  where p_search is null or o.name ilike '%' || p_search || '%' or o.slug ilike '%' || p_search || '%';
  select coalesce(jsonb_agg(q.payload order by q.created_at desc), '[]'::jsonb) into v_customers
  from (
    select o.created_at,
      jsonb_build_object(
        'id', o.id, 'name', o.name, 'slug', o.slug, 'status', o.status, 'created_at', o.created_at,
        'members', (select count(*) from public.organization_members m where m.organization_id = o.id and m.status = 'active'),
        'contacts', (select count(*) from public.contacts c where c.organization_id = o.id),
        'campaigns', (select count(*) from public.campaigns c where c.organization_id = o.id),
        'calls', (select count(*) from public.calls c where c.organization_id = o.id),
        'credit_balance', (select ca.balance from public.credit_accounts ca where ca.organization_id = o.id),
        'owner', (select jsonb_build_object('name', p.full_name, 'email', p.email, 'phone', p.phone)
                  from public.organization_members m join public.profiles p on p.id = m.user_id
                  where m.organization_id = o.id and m.role = 'organization_owner' and m.status = 'active' limit 1)
      ) as payload
    from public.organizations o
    where p_search is null or o.name ilike '%' || p_search || '%' or o.slug ilike '%' || p_search || '%'
    order by o.created_at desc
    limit p_limit offset p_offset
  ) q;
  return jsonb_build_object('total', v_total, 'customers', v_customers);
end;
$$;
revoke all on function public.platform_admin_customers(text, integer, integer) from public, anon;
grant execute on function public.platform_admin_customers(text, integer, integer) to authenticated;

create or replace function public.platform_admin_customer_detail(p_organization_id uuid)
returns jsonb language plpgsql stable security definer
set search_path = public, pg_temp
as $$
declare v_result jsonb;
begin
  if not public.is_platform_admin() then raise exception 'Platform administrator access required' using errcode = '42501'; end if;
  select jsonb_build_object(
    'organization', jsonb_build_object('id', o.id, 'name', o.name, 'slug', o.slug, 'status', o.status, 'created_at', o.created_at),
    'members', (select coalesce(jsonb_agg(jsonb_build_object('user_id', m.user_id, 'role', m.role, 'status', m.status, 'full_name', p.full_name, 'email', p.email, 'phone', p.phone) order by m.created_at), '[]'::jsonb)
                from public.organization_members m left join public.profiles p on p.id = m.user_id where m.organization_id = o.id),
    'crm', jsonb_build_object(
      'contacts', (select count(*) from public.contacts c where c.organization_id = o.id),
      'leads', (select count(*) from public.crm_leads l where l.organization_id = o.id),
      'campaigns', (select count(*) from public.campaigns c where c.organization_id = o.id),
      'calls', (select count(*) from public.calls c where c.organization_id = o.id),
      'call_minutes', (select coalesce(sum(duration_seconds),0)::numeric / 60 from public.calls c where c.organization_id = o.id)
    ),
    'credit_balance', (select ca.balance from public.credit_accounts ca where ca.organization_id = o.id),
    'transactions', (select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'kind', t.kind, 'amount', t.amount, 'balance_after', t.balance_after, 'reason', t.reason, 'created_at', t.created_at) order by t.created_at desc), '[]'::jsonb)
                     from public.credit_transactions t where t.id in (select t2.id from public.credit_transactions t2 where t2.organization_id = o.id order by t2.created_at desc limit 50)),
    'campaign_history', (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'status', c.status, 'created_at', c.created_at) order by c.created_at desc), '[]'::jsonb)
                        from public.campaigns c where c.id in (select c2.id from public.campaigns c2 where c2.organization_id = o.id order by c2.created_at desc limit 50)),
    'call_history', (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'status', c.status, 'outcome', c.outcome, 'duration_seconds', c.duration_seconds, 'created_at', c.created_at) order by c.created_at desc), '[]'::jsonb)
                     from public.calls c where c.id in (select c2.id from public.calls c2 where c2.organization_id = o.id order by c2.created_at desc limit 50)),
    'audit_history', (select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'action', a.action, 'reason', a.reason, 'created_at', a.created_at, 'actor_user_id', a.actor_user_id) order by a.created_at desc), '[]'::jsonb)
                     from public.audit_logs a where a.id in (select a2.id from public.audit_logs a2 where a2.organization_id = o.id order by a2.created_at desc limit 50))
  ) into v_result
  from public.organizations o where o.id = p_organization_id;
  return v_result;
end;
$$;
revoke all on function public.platform_admin_customer_detail(uuid) from public, anon;
grant execute on function public.platform_admin_customer_detail(uuid) to authenticated;

create or replace function public.admin_set_organization_status(
  p_organization_id uuid,
  p_status text,
  p_reason text,
  p_request_id text
)
returns text language plpgsql security definer
set search_path = public, pg_temp
as $$
declare v_status text; v_existing public.audit_logs%rowtype;
begin
  if not public.is_platform_admin() then raise exception 'Platform administrator access required' using errcode = '42501'; end if;
  if p_status not in ('pending','active','suspended','closed') or nullif(btrim(p_reason), '') is null or nullif(btrim(p_request_id), '') is null then
    raise exception 'A valid account status, reason, and request reference are required' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_request_id, 0));
  select * into v_existing from public.audit_logs where request_id = p_request_id;
  if found then
    if v_existing.action <> 'organization_status_change' or v_existing.organization_id <> p_organization_id or v_existing.metadata ->> 'new_status' is distinct from p_status then
      raise exception 'Request reference was already used for a different action' using errcode = '23505';
    end if;
    return p_status;
  end if;
  update public.organizations set status = p_status, updated_at = now()
  where id = p_organization_id returning status into v_status;
  if not found then raise exception 'Organization not found' using errcode = 'P0002'; end if;
  insert into public.audit_logs (organization_id, actor_user_id, actor_platform_role, action,
    target_type, target_id, reason, request_id, metadata)
  values (p_organization_id, auth.uid(), 'super_admin', 'organization_status_change',
    'organization', p_organization_id, btrim(p_reason), p_request_id,
    jsonb_build_object('new_status', p_status));
  return v_status;
end;
$$;
revoke all on function public.admin_set_organization_status(uuid, text, text, text) from public, anon;
grant execute on function public.admin_set_organization_status(uuid, text, text, text) to authenticated;

create or replace function public.admin_set_pricing(
  p_tier text,
  p_rate_per_minute numeric,
  p_minimum_recharge numeric,
  p_request_id text
)
returns uuid language plpgsql security definer
set search_path = public, pg_temp
as $$
declare v_rule_id uuid; v_existing public.audit_logs%rowtype; v_now timestamptz := now();
begin
  if not public.is_platform_admin() then raise exception 'Platform administrator access required' using errcode = '42501'; end if;
  if p_tier not in ('basic','standard','premium') or p_rate_per_minute is null or p_rate_per_minute <= 0
     or p_rate_per_minute <> round(p_rate_per_minute, 4) or p_minimum_recharge is null
     or p_minimum_recharge < 0 or p_minimum_recharge <> round(p_minimum_recharge, 2)
     or nullif(btrim(p_request_id), '') is null then
    raise exception 'Valid pricing values and request reference are required' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('pricing:' || p_tier, 0));
  select * into v_existing from public.audit_logs where request_id = p_request_id;
  if found then
    if v_existing.action <> 'pricing_change' or v_existing.metadata ->> 'tier' is distinct from p_tier
       or (v_existing.metadata ->> 'rate_per_minute')::numeric is distinct from p_rate_per_minute
       or (v_existing.metadata ->> 'minimum_recharge')::numeric is distinct from p_minimum_recharge then
      raise exception 'Request reference was already used for a different action' using errcode = '23505';
    end if;
    return (v_existing.metadata ->> 'pricing_rule_id')::uuid;
  end if;
  update public.pricing_rules set effective_to = v_now where tier = p_tier and effective_to is null;
  insert into public.pricing_rules (tier, rate_per_minute, minimum_recharge, configured_by, effective_from)
  values (p_tier, p_rate_per_minute, p_minimum_recharge, auth.uid(), v_now)
  returning id into v_rule_id;
  insert into public.audit_logs (actor_user_id, actor_platform_role, action, target_type, target_id, reason, request_id, metadata)
  values (auth.uid(), 'super_admin', 'pricing_change', 'pricing_rule', v_rule_id, 'Platform pricing updated', p_request_id,
    jsonb_build_object('tier', p_tier, 'rate_per_minute', p_rate_per_minute, 'minimum_recharge', p_minimum_recharge, 'pricing_rule_id', v_rule_id));
  return v_rule_id;
end;
$$;
revoke all on function public.admin_set_pricing(text, numeric, numeric, text) from public, anon;
grant execute on function public.admin_set_pricing(text, numeric, numeric, text) to authenticated;

create or replace function public.complete_contact_import(
  p_import_job_id uuid,
  p_valid_contacts jsonb,
  p_errors jsonb default '[]'::jsonb,
  p_duplicate_mode text default 'skip'
)
returns jsonb language plpgsql security definer
set search_path = public, pg_temp
as $$
declare
  v_job public.import_jobs%rowtype;
  v_item jsonb;
  v_row integer;
  v_contact_id uuid;
  v_valid integer := 0;
  v_saved integer := 0;
  v_invalid integer := 0;
  v_error_message text;
begin
  select * into v_job from public.import_jobs where id = p_import_job_id for update;
  if not found then raise exception 'Import job not found' using errcode = 'P0002'; end if;
  if not public.has_org_role(v_job.organization_id, array['organization_owner','organization_admin','manager']) then
    raise exception 'Contact import access required' using errcode = '42501';
  end if;
  if p_duplicate_mode is null or p_duplicate_mode not in ('skip','update') or p_valid_contacts is null or p_errors is null
     or jsonb_typeof(p_valid_contacts) <> 'array' or jsonb_typeof(p_errors) <> 'array' then
    raise exception 'Invalid import payload' using errcode = '22023';
  end if;
  if v_job.status = 'completed' then
    return jsonb_build_object('imported_rows', v_job.imported_rows, 'error_rows', v_job.error_rows, 'status', v_job.status);
  end if;
  if v_job.status not in ('validated','processing') then raise exception 'Import job is not ready to process' using errcode = 'P0001'; end if;
  update public.import_jobs set status = 'processing', updated_at = now() where id = v_job.id;

  for v_item in select value from jsonb_array_elements(p_errors) loop
    v_row := nullif(v_item ->> 'row_number', '')::integer;
    v_error_message := coalesce(nullif(v_item ->> 'error_message', ''), 'Invalid row');
    if v_row is not null and v_row > 0 then
      insert into public.import_errors (organization_id, import_job_id, row_number, row_data, error_message)
      values (v_job.organization_id, v_job.id, v_row, coalesce(v_item -> 'row_data', '{}'::jsonb), v_error_message)
      on conflict (import_job_id, row_number) do update set row_data = excluded.row_data, error_message = excluded.error_message;
      v_invalid := v_invalid + 1;
    end if;
  end loop;

  for v_item in select value from jsonb_array_elements(p_valid_contacts) loop
    v_row := nullif(v_item ->> 'row_number', '')::integer;
    if v_row is null or v_row <= 0
       or nullif(btrim(v_item ->> 'name'), '') is null
       or coalesce(v_item ->> 'phone', '') !~ '^\+91[6-9][0-9]{9}$'
       or (nullif(btrim(v_item ->> 'email'), '') is not null and v_item ->> 'email' !~* '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$') then
      v_error_message := 'Server validation failed for this row';
      if v_row is not null and v_row > 0 then
        insert into public.import_errors (organization_id, import_job_id, row_number, row_data, error_message)
        values (v_job.organization_id, v_job.id, v_row, coalesce(v_item -> 'row_data', v_item), v_error_message)
        on conflict (import_job_id, row_number) do update set row_data = excluded.row_data, error_message = excluded.error_message;
      end if;
      v_invalid := v_invalid + 1;
      continue;
    end if;
    v_valid := v_valid + 1;

    if p_duplicate_mode = 'update' then
      insert into public.contacts (organization_id, created_by, name, phone, email, company, location)
      values (v_job.organization_id, auth.uid(), btrim(v_item ->> 'name'), v_item ->> 'phone',
        nullif(btrim(v_item ->> 'email'), ''), nullif(btrim(v_item ->> 'company'), ''), nullif(btrim(v_item ->> 'location'), ''))
      on conflict (organization_id, phone) do update set
        name = excluded.name, email = excluded.email, company = excluded.company,
        location = excluded.location, updated_at = now()
      returning id into v_contact_id;
    else
      insert into public.contacts (organization_id, created_by, name, phone, email, company, location)
      values (v_job.organization_id, auth.uid(), btrim(v_item ->> 'name'), v_item ->> 'phone',
        nullif(btrim(v_item ->> 'email'), ''), nullif(btrim(v_item ->> 'company'), ''), nullif(btrim(v_item ->> 'location'), ''))
      on conflict (organization_id, phone) do nothing
      returning id into v_contact_id;
    end if;
    if v_contact_id is not null then v_saved := v_saved + 1; end if;
    v_contact_id := null;
  end loop;

  update public.import_jobs set status = 'completed', total_rows = v_valid + v_invalid,
    imported_rows = v_saved, error_rows = v_invalid, updated_at = now() where id = v_job.id;
  return jsonb_build_object('imported_rows', v_saved, 'error_rows', v_invalid,
    'duplicate_rows', greatest(v_valid - v_saved, 0), 'status', 'completed');
end;
$$;
revoke all on function public.complete_contact_import(uuid, jsonb, jsonb, text) from public, anon;
grant execute on function public.complete_contact_import(uuid, jsonb, jsonb, text) to authenticated;

create or replace function public.create_campaign_draft(
  p_organization_id uuid,
  p_name text,
  p_agent_id uuid default null,
  p_language text default null,
  p_script text default null,
  p_scheduled_at timestamptz default null,
  p_contact_ids uuid[] default '{}'
)
returns jsonb language plpgsql security definer
set search_path = public, pg_temp
as $$
declare
  v_campaign_id uuid;
  v_requested integer;
  v_inserted integer;
begin
  if not public.has_org_role(p_organization_id, array['organization_owner','organization_admin','manager']) then
    raise exception 'Campaign management access required' using errcode = '42501';
  end if;
  if p_agent_id is not null and not exists (
    select 1 from public.ai_agents a
    where a.id = p_agent_id and a.organization_id = p_organization_id and a.status <> 'archived'
  ) then
    raise exception 'Agent is not available in this organization' using errcode = '23503';
  end if;

  select count(distinct x)::integer into v_requested from unnest(coalesce(p_contact_ids, '{}'::uuid[])) x;
  insert into public.campaigns (organization_id, agent_id, name, status, language, script, scheduled_at, created_by)
  values (p_organization_id, p_agent_id, btrim(p_name), case when p_scheduled_at is null then 'draft' else 'scheduled' end,
          nullif(btrim(p_language), ''), nullif(btrim(p_script), ''), p_scheduled_at, auth.uid())
  returning id into v_campaign_id;

  insert into public.campaign_contacts (organization_id, campaign_id, contact_id, idempotency_key)
  select p_organization_id, v_campaign_id, c.id, v_campaign_id::text || ':' || c.id::text
  from public.contacts c
  where c.organization_id = p_organization_id
    and c.id = any(coalesce(p_contact_ids, '{}'::uuid[]))
    and c.consent_status = 'consented'
    and not c.do_not_call
  on conflict (campaign_id, contact_id) do nothing;
  get diagnostics v_inserted = row_count;

  return jsonb_build_object('campaign_id', v_campaign_id, 'added_contacts', v_inserted,
                            'excluded_contacts', greatest(v_requested - v_inserted, 0));
end;
$$;
revoke all on function public.create_campaign_draft(uuid, text, uuid, text, text, timestamptz, uuid[]) from public, anon;
grant execute on function public.create_campaign_draft(uuid, text, uuid, text, text, timestamptz, uuid[]) to authenticated;

create or replace function public.consume_credits(
  p_organization_id uuid,
  p_amount numeric,
  p_idempotency_key text,
  p_reference text default null,
  p_rate_snapshot numeric default null,
  p_metadata jsonb default '{}'::jsonb
)
returns uuid language plpgsql security definer
set search_path = public, pg_temp
as $$
declare
  v_account_id uuid;
  v_transaction_id uuid;
  v_balance numeric(16,4);
begin
  if p_amount is null or p_amount <= 0 or p_amount <> round(p_amount, 4) or nullif(btrim(p_idempotency_key), '') is null then
    raise exception 'A positive amount and idempotency key are required' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_idempotency_key, 0));
  select id into v_transaction_id from public.credit_transactions where idempotency_key = p_idempotency_key;
  if v_transaction_id is not null then
    if not exists (select 1 from public.credit_transactions where id = v_transaction_id and organization_id = p_organization_id and kind = 'usage' and amount = -p_amount) then
      raise exception 'Idempotency key was already used for a different transaction' using errcode = '23505';
    end if;
    return v_transaction_id;
  end if;

  update public.credit_accounts
  set balance = balance - p_amount, updated_at = now()
  where organization_id = p_organization_id and balance >= p_amount
  returning id, balance into v_account_id, v_balance;
  if v_account_id is null then
    raise exception 'Insufficient credits or credit account not found' using errcode = 'P0001';
  end if;

  insert into public.credit_transactions (organization_id, account_id, kind, amount, balance_after,
    idempotency_key, reference, reason, rate_snapshot, metadata)
  values (p_organization_id, v_account_id, 'usage', -p_amount, v_balance,
    p_idempotency_key, p_reference, 'Billable call usage', p_rate_snapshot, coalesce(p_metadata, '{}'::jsonb))
  returning id into v_transaction_id;
  return v_transaction_id;
end;
$$;
revoke all on function public.consume_credits(uuid, numeric, text, text, numeric, jsonb) from public, anon, authenticated;
grant execute on function public.consume_credits(uuid, numeric, text, text, numeric, jsonb) to service_role;

create or replace function public.credit_verified_payment(p_payment_order_id uuid, p_payment_event_id uuid)
returns uuid language plpgsql security definer
set search_path = public, pg_temp
as $$
declare
  v_order public.payment_orders%rowtype;
  v_event public.payment_events%rowtype;
  v_account_id uuid;
  v_transaction_id uuid;
  v_balance numeric(16,4);
  v_key text;
begin
  select * into v_order from public.payment_orders where id = p_payment_order_id for update;
  if not found then raise exception 'Payment order not found' using errcode = 'P0002'; end if;
  select * into v_event from public.payment_events where id = p_payment_event_id;
  if not found or not v_event.signature_verified or v_event.payment_order_id <> v_order.id
     or v_event.provider <> v_order.provider or v_event.amount <> v_order.amount
     or v_event.currency <> v_order.currency then
    raise exception 'A verified matching payment event is required' using errcode = '42501';
  end if;
  v_key := 'payment-event:' || v_event.id::text;
  select id into v_transaction_id from public.credit_transactions where idempotency_key = v_key;
  if v_transaction_id is not null then return v_transaction_id; end if;
  if v_order.status not in ('created', 'pending') then
    raise exception 'Payment order is not eligible for crediting' using errcode = 'P0001';
  end if;

  update public.credit_accounts
  set balance = balance + v_order.amount, updated_at = now()
  where organization_id = v_order.organization_id
  returning id, balance into v_account_id, v_balance;
  if v_account_id is null then raise exception 'Organization credit account not found' using errcode = 'P0002'; end if;
  update public.payment_orders set status = 'paid', updated_at = now() where id = v_order.id;
  update public.payment_events set processed_at = now() where id = v_event.id;
  insert into public.credit_transactions (organization_id, account_id, kind, amount, balance_after,
    idempotency_key, reference, reason, metadata)
  values (v_order.organization_id, v_account_id, 'recharge', v_order.amount, v_balance,
    v_key, coalesce(v_order.provider_order_id, v_order.id::text), 'Verified payment recharge',
    jsonb_build_object('payment_order_id', v_order.id, 'payment_event_id', v_event.id, 'provider', v_order.provider))
  returning id into v_transaction_id;
  return v_transaction_id;
end;
$$;
revoke all on function public.credit_verified_payment(uuid, uuid) from public, anon, authenticated;
grant execute on function public.credit_verified_payment(uuid, uuid) to service_role;

create or replace function public.admin_adjust_credits(
  p_organization_id uuid,
  p_amount numeric,
  p_reason text,
  p_idempotency_key text,
  p_kind text default 'adjustment'
)
returns uuid language plpgsql security definer
set search_path = public, pg_temp
as $$
declare
  v_account_id uuid;
  v_transaction_id uuid;
  v_balance numeric(16,4);
begin
  if not public.is_platform_admin() then raise exception 'Platform administrator access required' using errcode = '42501'; end if;
  if p_amount is null or p_amount = 0 or p_amount <> round(p_amount, 4) or nullif(btrim(p_reason), '') is null or nullif(btrim(p_idempotency_key), '') is null or p_kind not in ('adjustment','promotional') then
    raise exception 'A non-zero amount, reason, and unique reference are required' using errcode = '22023';
  end if;
  if p_kind = 'promotional' and p_amount < 0 then raise exception 'Promotional credits must be positive' using errcode = '22023'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_idempotency_key, 0));
  select id into v_transaction_id from public.credit_transactions where idempotency_key = p_idempotency_key;
  if v_transaction_id is not null then
    if not exists (select 1 from public.credit_transactions where id = v_transaction_id and organization_id = p_organization_id and amount = p_amount and kind = p_kind) then
      raise exception 'Idempotency key was already used for a different transaction' using errcode = '23505';
    end if;
    return v_transaction_id;
  end if;

  update public.credit_accounts set balance = balance + p_amount, updated_at = now()
  where organization_id = p_organization_id and balance + p_amount >= 0
  returning id, balance into v_account_id, v_balance;
  if v_account_id is null then raise exception 'Credit account not found or adjustment would create a negative balance' using errcode = 'P0001'; end if;
  insert into public.credit_transactions (organization_id, account_id, kind, amount, balance_after,
    idempotency_key, reason, actor_user_id, metadata)
  values (p_organization_id, v_account_id, p_kind, p_amount, v_balance, p_idempotency_key,
    btrim(p_reason), auth.uid(), jsonb_build_object('administrator_id', auth.uid()))
  returning id into v_transaction_id;
  insert into public.audit_logs (organization_id, actor_user_id, actor_platform_role, action,
    target_type, target_id, reason, metadata)
  values (p_organization_id, auth.uid(), 'super_admin', 'credit_adjustment', 'credit_transaction',
    v_transaction_id, btrim(p_reason), jsonb_build_object('amount', p_amount, 'kind', p_kind));
  return v_transaction_id;
end;
$$;
revoke all on function public.admin_adjust_credits(uuid, numeric, text, text, text) from public, anon;
grant execute on function public.admin_adjust_credits(uuid, numeric, text, text, text) to authenticated;

-- Signup provisioning is transactional and retry-safe. The prior profile trigger
-- is replaced so a new identity also receives its first organization and wallet.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer
set search_path = public, pg_temp
as $$
declare
  v_org_id uuid;
  v_slug text;
  v_company text;
begin
  insert into public.profiles (id, full_name, company_name, phone, email, updated_at)
  values (new.id,
          new.raw_user_meta_data ->> 'full_name',
          new.raw_user_meta_data ->> 'company_name',
          new.raw_user_meta_data ->> 'phone',
          new.email,
          now())
  on conflict (id) do update set
    full_name = coalesce(excluded.full_name, public.profiles.full_name),
    company_name = coalesce(excluded.company_name, public.profiles.company_name),
    phone = coalesce(excluded.phone, public.profiles.phone),
    email = coalesce(excluded.email, public.profiles.email),
    updated_at = now();

  if not exists (select 1 from public.organization_members m where m.user_id = new.id) then
    v_company := nullif(btrim(new.raw_user_meta_data ->> 'company_name'), '');
    v_slug := 'org-' || replace(new.id::text, '-', '');
    insert into public.organizations (name, slug)
      values (coalesce(v_company, nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''), 'New') || ' Workspace', v_slug)
      on conflict (slug) do update set slug = excluded.slug
      returning id into v_org_id;
    insert into public.organization_members (organization_id, user_id, role, status)
      values (v_org_id, new.id, 'organization_owner', 'active')
      on conflict (organization_id, user_id) do nothing;
    insert into public.credit_accounts (organization_id, balance)
      values (v_org_id, 0) on conflict (organization_id) do nothing;
  end if;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
for each row execute procedure public.handle_new_user();

-- Add initial configurable prices only when a tier has no current rule.
insert into public.pricing_rules (tier, rate_per_minute)
select v.tier, v.rate
from (values ('basic', 3.50::numeric), ('standard', 5.00::numeric), ('premium', 7.00::numeric)) as v(tier, rate)
where not exists (
  select 1 from public.pricing_rules p where p.tier = v.tier and p.effective_to is null
);

-- Enable RLS on all new public tables, including service-only event and admin tables.
do $$
declare r record;
begin
  for r in
    select tablename from pg_tables
    where schemaname = 'public'
      and tablename in (
        'organizations','organization_members','organization_invitations','platform_admins',
        'credit_accounts','pricing_rules','credit_transactions','payment_orders','payment_events',
        'contacts','contact_groups','contact_group_members','custom_field_definitions','follow_up_tasks',
        'ai_agents','campaigns','campaign_contacts','calls','call_events','call_transcripts','call_recordings','call_analytics',
        'import_jobs','import_errors','notifications','notification_preferences','integration_accounts','webhook_events','audit_logs',
        'platform_announcements','support_tickets','support_messages'
      )
  loop
    execute format('alter table public.%I enable row level security', r.tablename);
  end loop;
end $$;

-- Tenant table policies. Writes are role-gated; customer data remains scoped to
-- active organizations. Privileged billing and call mutations stay server-only.
create policy org_select on public.organizations for select to authenticated
using (public.has_org_role(id, null) or public.is_platform_admin());
create policy org_update on public.organizations for update to authenticated
using (public.has_org_role(id, array['organization_owner','organization_admin']))
with check (public.has_org_role(id, array['organization_owner','organization_admin']));

create policy org_member_select on public.organization_members for select to authenticated
using (public.has_org_role(organization_id, null) or public.is_platform_admin());

create policy invitations_select on public.organization_invitations for select to authenticated
using (public.has_org_role(organization_id, array['organization_owner','organization_admin','manager']));
create policy invitations_manage on public.organization_invitations for all to authenticated
using (public.has_org_role(organization_id, array['organization_owner','organization_admin']))
with check (public.has_org_role(organization_id, array['organization_owner','organization_admin']));

create policy profiles_select_org on public.profiles for select to authenticated
using (id = auth.uid() or exists (
  select 1 from public.organization_members self
  join public.organization_members peer on peer.organization_id = self.organization_id
  where self.user_id = auth.uid() and self.status = 'active' and peer.user_id = id and peer.status = 'active'
));

-- Generic tenant policies for ordinary organization-owned records.
do $$
declare t text;
begin
  foreach t in array array[
    'contacts','contact_groups','contact_group_members','custom_field_definitions','follow_up_tasks',
    'ai_agents','campaigns','campaign_contacts','calls','call_events','call_transcripts','call_recordings','call_analytics',
    'import_jobs','import_errors','integration_accounts'
  ] loop
    execute format('create policy %I on public.%I for select to authenticated using (public.has_org_role(organization_id, null))', t || '_org_select', t);
  end loop;
end $$;

create policy contacts_insert on public.contacts for insert to authenticated
with check (public.has_org_role(organization_id, array['organization_owner','organization_admin','manager','agent']));
create policy contacts_update on public.contacts for update to authenticated
using (public.has_org_role(organization_id, array['organization_owner','organization_admin','manager','agent']))
with check (public.has_org_role(organization_id, array['organization_owner','organization_admin','manager','agent']));
create policy contacts_delete on public.contacts for delete to authenticated
using (public.has_org_role(organization_id, array['organization_owner','organization_admin','manager']));

create policy groups_insert on public.contact_groups for insert to authenticated
with check (public.has_org_role(organization_id, array['organization_owner','organization_admin','manager']));
create policy groups_update on public.contact_groups for update to authenticated
using (public.has_org_role(organization_id, array['organization_owner','organization_admin','manager']))
with check (public.has_org_role(organization_id, array['organization_owner','organization_admin','manager']));
create policy groups_delete on public.contact_groups for delete to authenticated
using (public.has_org_role(organization_id, array['organization_owner','organization_admin','manager']));
create policy group_members_manage on public.contact_group_members for all to authenticated
using (public.has_org_role(organization_id, array['organization_owner','organization_admin','manager']))
with check (public.has_org_role(organization_id, array['organization_owner','organization_admin','manager']));
create policy custom_fields_manage on public.custom_field_definitions for all to authenticated
using (public.has_org_role(organization_id, array['organization_owner','organization_admin','manager']))
with check (public.has_org_role(organization_id, array['organization_owner','organization_admin','manager']));
create policy follow_up_tasks_manage on public.follow_up_tasks for all to authenticated
using (public.has_org_role(organization_id, array['organization_owner','organization_admin','manager','agent']))
with check (public.has_org_role(organization_id, array['organization_owner','organization_admin','manager','agent']));
create policy import_jobs_manage on public.import_jobs for all to authenticated
using (public.has_org_role(organization_id, array['organization_owner','organization_admin','manager']))
with check (public.has_org_role(organization_id, array['organization_owner','organization_admin','manager']));
create policy integrations_manage on public.integration_accounts for all to authenticated
using (public.has_org_role(organization_id, array['organization_owner','organization_admin']))
with check (public.has_org_role(organization_id, array['organization_owner','organization_admin']));

create policy agents_insert on public.ai_agents for insert to authenticated
with check (public.has_org_role(organization_id, array['organization_owner','organization_admin','manager']));
create policy agents_update on public.ai_agents for update to authenticated
using (public.has_org_role(organization_id, array['organization_owner','organization_admin','manager']))
with check (public.has_org_role(organization_id, array['organization_owner','organization_admin','manager']));

create policy campaigns_insert on public.campaigns for insert to authenticated
with check (public.has_org_role(organization_id, array['organization_owner','organization_admin','manager']) and status = 'draft');
create policy campaigns_update on public.campaigns for update to authenticated
using (public.has_org_role(organization_id, array['organization_owner','organization_admin','manager']) and status in ('draft','scheduled','paused'))
with check (public.has_org_role(organization_id, array['organization_owner','organization_admin','manager']) and status in ('draft','scheduled','paused'));

-- Authenticated users can read their own notifications/preferences only.
create policy notifications_self on public.notifications for update to authenticated
using (user_id = auth.uid() and public.has_org_role(organization_id, null))
with check (user_id = auth.uid() and public.has_org_role(organization_id, null));
create policy notifications_select_self on public.notifications for select to authenticated
using (user_id = auth.uid() and public.has_org_role(organization_id, null));
create policy preferences_select_self on public.notification_preferences for select to authenticated
using (user_id = auth.uid() and public.has_org_role(organization_id, null));
create policy preferences_self on public.notification_preferences for all to authenticated
using (user_id = auth.uid() and public.has_org_role(organization_id, null))
with check (user_id = auth.uid() and public.has_org_role(organization_id, null));

create policy credit_accounts_select on public.credit_accounts for select to authenticated
using (public.has_org_role(organization_id, array['organization_owner','organization_admin','billing_manager']) or public.is_platform_admin());
create policy credit_transactions_select on public.credit_transactions for select to authenticated
using (public.has_org_role(organization_id, array['organization_owner','organization_admin','billing_manager']) or public.is_platform_admin());
create policy payment_orders_select on public.payment_orders for select to authenticated
using (public.has_org_role(organization_id, array['organization_owner','organization_admin','billing_manager']) or public.is_platform_admin());
create policy pricing_rules_read on public.pricing_rules for select to authenticated using (true);

-- Remove the old user-id policies after CRM ownership has been backfilled.
-- Leaving them would let suspended users bypass organization membership checks.
drop policy if exists "Users can view their own leads" on public.crm_leads;
drop policy if exists "Users can insert their own leads" on public.crm_leads;
drop policy if exists "Users can update their own leads" on public.crm_leads;
drop policy if exists "Users can delete their own leads" on public.crm_leads;
drop policy if exists "Users can view their own lead activities" on public.crm_activities;
drop policy if exists "Users can insert their own lead activities" on public.crm_activities;
drop policy if exists "Users can delete their own lead activities" on public.crm_activities;

create policy legacy_leads_org_select on public.crm_leads for select to authenticated
using (public.has_org_role(organization_id, null));
create policy legacy_leads_org_insert on public.crm_leads for insert to authenticated
with check (public.has_org_role(organization_id, array['organization_owner','organization_admin','manager','agent']));
create policy legacy_leads_org_update on public.crm_leads for update to authenticated
using (public.has_org_role(organization_id, array['organization_owner','organization_admin','manager','agent']))
with check (public.has_org_role(organization_id, array['organization_owner','organization_admin','manager','agent']));
create policy legacy_leads_org_delete on public.crm_leads for delete to authenticated
using (public.has_org_role(organization_id, array['organization_owner','organization_admin','manager']));
create policy legacy_activities_org_select on public.crm_activities for select to authenticated
using (public.has_org_role(organization_id, null));
create policy legacy_activities_org_insert on public.crm_activities for insert to authenticated
with check (public.has_org_role(organization_id, array['organization_owner','organization_admin','manager','agent']));

create policy audit_logs_read on public.audit_logs for select to authenticated
using (
  public.is_platform_admin()
  or (organization_id is not null and public.has_org_role(organization_id, array['organization_owner','organization_admin']))
);
create policy announcements_read on public.platform_announcements for select to authenticated
using (status = 'published' and (starts_at is null or starts_at <= now()) and (ends_at is null or ends_at > now()));
create policy support_tickets_select on public.support_tickets for select to authenticated
using (public.has_org_role(organization_id, null));
create policy support_tickets_insert on public.support_tickets for insert to authenticated
with check (opened_by = auth.uid() and public.has_org_role(organization_id, null));
create policy support_tickets_update on public.support_tickets for update to authenticated
using (public.has_org_role(organization_id, array['organization_owner','organization_admin']))
with check (public.has_org_role(organization_id, array['organization_owner','organization_admin']));
create policy support_messages_select on public.support_messages for select to authenticated
using (public.has_org_role(organization_id, null));
create policy support_messages_insert on public.support_messages for insert to authenticated
with check (author_user_id = auth.uid() and author_is_platform = false and public.has_org_role(organization_id, null));

-- Ledger and audit rows are append-only. Corrections use compensating entries.
create or replace function public.reject_immutable_row_mutation()
returns trigger language plpgsql
set search_path = public, pg_temp
as $$ begin raise exception 'Rows in % are append-only', tg_table_name; end $$;
create trigger credit_transactions_immutable before update or delete on public.credit_transactions
for each row execute procedure public.reject_immutable_row_mutation();
create trigger audit_logs_immutable before update or delete on public.audit_logs
for each row execute procedure public.reject_immutable_row_mutation();

-- Explicit grants: browser clients can read scoped data and perform allowed CRM
-- work. Financial writes, webhook intake, audit writes, and call-state mutation
-- are deliberately reserved for trusted server processes.
grant select, update on public.organizations to authenticated;
grant select on public.organization_members to authenticated;
grant select, insert, update, delete on public.organization_invitations to authenticated;
grant select on public.platform_admins to authenticated;
grant select, insert, update, delete on public.contacts, public.contact_groups, public.contact_group_members,
  public.custom_field_definitions, public.follow_up_tasks, public.ai_agents, public.campaigns,
  public.campaign_contacts, public.notifications, public.notification_preferences to authenticated;
grant select on public.calls, public.call_events, public.call_transcripts, public.call_recordings,
  public.call_analytics, public.credit_accounts, public.credit_transactions, public.payment_orders,
  public.payment_events, public.import_jobs, public.import_errors, public.integration_accounts,
  public.pricing_rules, public.audit_logs, public.support_tickets, public.support_messages,
  public.platform_announcements to authenticated;
grant select, insert on public.support_tickets, public.support_messages to authenticated;
grant select, insert, update, delete on public.crm_leads to authenticated;
grant select, insert, delete on public.crm_activities to authenticated;

-- Private organization-scoped storage. Any existing bucket using these reserved
-- IDs stops this migration because existing storage policies require review.
do $$
begin
  if exists (select 1 from storage.buckets where id in ('contact-imports','call-recordings','call-exports','customer-documents')) then
    raise exception 'A reserved SambhashAI storage bucket already exists; review its policies and data before migration';
  end if;
end $$;
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('contact-imports', 'contact-imports', false, 26214400, array['text/csv','application/vnd.ms-excel','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet']),
  ('call-recordings', 'call-recordings', false, 524288000, array['audio/mpeg','audio/wav','audio/mp4','audio/ogg']),
  ('call-exports', 'call-exports', false, 52428800, array['text/csv','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','application/pdf']),
  ('customer-documents', 'customer-documents', false, 52428800, array['application/pdf','image/jpeg','image/png'])
on conflict (id) do nothing;

create policy "organization members read private sambhash files"
on storage.objects for select to authenticated
using (
  bucket_id in ('contact-imports','call-recordings','call-exports','customer-documents')
  and exists (
    select 1 from public.organization_members m
    join public.organizations o on o.id = m.organization_id
    where m.organization_id::text = (storage.foldername(name))[1]
      and m.user_id = auth.uid() and m.status = 'active' and o.status = 'active'
  )
);
create policy "organization managers upload private sambhash files"
on storage.objects for insert to authenticated
with check (
  bucket_id in ('contact-imports','call-exports','customer-documents')
  and exists (
    select 1 from public.organization_members m
    join public.organizations o on o.id = m.organization_id
    where m.organization_id::text = (storage.foldername(name))[1]
      and m.user_id = auth.uid() and m.status = 'active' and o.status = 'active'
      and m.role in ('organization_owner','organization_admin','manager')
  )
);
create policy "organization managers delete private sambhash files"
on storage.objects for delete to authenticated
using (
  bucket_id in ('contact-imports','call-exports','customer-documents')
  and exists (
    select 1 from public.organization_members m
    where m.organization_id::text = (storage.foldername(name))[1]
      and m.user_id = auth.uid() and m.status = 'active'
      and m.role in ('organization_owner','organization_admin','manager')
  )
);

commit;
