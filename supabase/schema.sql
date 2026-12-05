-- Sambhash AI: Supabase Auth Profiles & CRM Schema
-- Run this SQL in your Supabase Dashboard -> SQL Editor

-- 1. Enable UUID extension if not already enabled
create extension if not exists "pgcrypto";

-- 2. User Profiles table (automatically populated on signup)
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text,
  company_name text,
  phone text,
  email text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

drop policy if exists "Users can view their own profile" on public.profiles;
create policy "Users can view their own profile"
  on public.profiles for select
  using (auth.uid() = id);

drop policy if exists "Users can update their own profile" on public.profiles;
create policy "Users can update their own profile"
  on public.profiles for update
  using (auth.uid() = id);

drop policy if exists "Users can insert their own profile" on public.profiles;
create policy "Users can insert their own profile"
  on public.profiles for insert
  with check (auth.uid() = id);

-- Trigger to auto-create profile when a new user signs up
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.profiles (id, full_name, company_name, phone, email)
  values (
    new.id,
    new.raw_user_meta_data ->> 'full_name',
    new.raw_user_meta_data ->> 'company_name',
    new.raw_user_meta_data ->> 'phone',
    new.email
  )
  on conflict (id) do update
  set
    full_name = excluded.full_name,
    company_name = excluded.company_name,
    phone = excluded.phone,
    email = excluded.email,
    updated_at = now();
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- 3. CRM Leads table
create table if not exists public.crm_leads (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  phone text not null,
  email text,
  company text,
  status text not null default 'New' check (status in ('New', 'Contacted', 'Qualified', 'Follow-Up', 'Converted', 'Lost')),
  intent text not null default 'Warm' check (intent in ('Hot', 'Warm', 'Cold')),
  source text not null default 'Manual',
  notes text,
  last_contacted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_crm_leads_user_id on public.crm_leads (user_id);
create index if not exists idx_crm_leads_status on public.crm_leads (user_id, status);

alter table public.crm_leads enable row level security;

drop policy if exists "Users can view their own leads" on public.crm_leads;
create policy "Users can view their own leads"
  on public.crm_leads for select
  using (auth.uid() = user_id);

drop policy if exists "Users can insert their own leads" on public.crm_leads;
create policy "Users can insert their own leads"
  on public.crm_leads for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users can update their own leads" on public.crm_leads;
create policy "Users can update their own leads"
  on public.crm_leads for update
  using (auth.uid() = user_id);

drop policy if exists "Users can delete their own leads" on public.crm_leads;
create policy "Users can delete their own leads"
  on public.crm_leads for delete
  using (auth.uid() = user_id);

-- 4. CRM Activities / Call & Note Timeline table
create table if not exists public.crm_activities (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  lead_id uuid not null references public.crm_leads (id) on delete cascade,
  type text not null default 'note' check (type in ('note', 'call', 'whatsapp', 'status_change')),
  summary text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_crm_activities_lead_id on public.crm_activities (lead_id, created_at desc);

alter table public.crm_activities enable row level security;

drop policy if exists "Users can view their own lead activities" on public.crm_activities;
create policy "Users can view their own lead activities"
  on public.crm_activities for select
  using (auth.uid() = user_id);

drop policy if exists "Users can insert their own lead activities" on public.crm_activities;
create policy "Users can insert their own lead activities"
  on public.crm_activities for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete their own lead activities" on public.crm_activities;
create policy "Users can delete their own lead activities"
  on public.crm_activities for delete
  using (auth.uid() = user_id);

-- 5. Explicit role grants (RLS policies above enforce per-user access)
grant usage on schema public to anon, authenticated;
grant select, insert, update on table public.profiles to authenticated;
grant select, insert, update, delete on table public.crm_leads to authenticated;
grant select, insert, delete on table public.crm_activities to authenticated;
