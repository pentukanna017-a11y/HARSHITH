-- FindBack Hackathon Schema for External Supabase (PostgreSQL)
-- Run this in your Supabase SQL Editor if connecting an external Supabase project
-- via SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in AI Studio Secrets.

create table if not exists public.hackathon_items (
  id bigint primary key,
  type text not null check (type in ('lost', 'found')),
  name text not null,
  category text not null,
  campus_zone text not null,
  color text default '',
  contact text not null,
  description text default '',
  done boolean not null default false,
  pickup_code text,
  claimed_by text,
  owner_uid text,
  reported_at timestamptz not null default now()
);

create table if not exists public.custody_reports (
  id bigserial primary key,
  owner_uid text not null,
  report_type text not null,
  item_name text not null,
  category text not null,
  campus_zone text not null,
  description text not null,
  pickup_code text,
  status text not null default 'open',
  created_at timestamptz not null default now()
);

create table if not exists public.decision_audits (
  id bigserial primary key,
  owner_uid text not null,
  lost_item_name text not null,
  found_item_name text not null,
  noul_prob text not null,
  triage_choice text not null,
  rubric_score text not null,
  created_at timestamptz not null default now()
);

alter table public.hackathon_items enable row level security;
alter table public.custody_reports enable row level security;
alter table public.decision_audits enable row level security;

-- Public read access for anonymized hackathon_items (secrets are never stored in this table)
drop policy if exists "Public can read hackathon items" on public.hackathon_items;
create policy "Public can read hackathon items"
  on public.hackathon_items for select
  using (true);
