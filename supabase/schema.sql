-- Chicking Wellingborough staff portal schema.
-- Run this in Supabase SQL Editor before inviting staff.
create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  email text not null unique,
  role text not null default 'employee' check (role in ('employee','manager')),
  hourly_rate numeric(8,2) not null default 0 check (hourly_rate >= 0),
  created_at timestamptz not null default now()
);

create table if not exists public.time_entries (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.profiles(id) on delete cascade,
  clock_in timestamptz not null default now(),
  clock_out timestamptz,
  created_at timestamptz not null default now(),
  constraint valid_clock_period check (clock_out is null or clock_out > clock_in)
);

create index if not exists time_entries_employee_clockin_idx
  on public.time_entries(employee_id, clock_in desc);

alter table public.profiles enable row level security;
alter table public.time_entries enable row level security;

-- SECURITY DEFINER avoids recursive RLS evaluation when checking a manager role.
create or replace function public.is_portal_manager()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'manager'
  );
$$;
revoke all on function public.is_portal_manager() from public;
grant execute on function public.is_portal_manager() to authenticated;

-- Employees can read their own profile; managers can read all profiles.
create policy "profile self or manager read" on public.profiles
for select to authenticated using (
  id = auth.uid() or public.is_portal_manager()
);

-- Managers can update staff details/rates.
create policy "manager updates profiles" on public.profiles
for update to authenticated using (public.is_portal_manager())
with check (public.is_portal_manager());

create policy "employee or manager reads time entries" on public.time_entries
for select to authenticated using (
  employee_id = auth.uid() or public.is_portal_manager()
);

create policy "employee clocks in own record" on public.time_entries
for insert to authenticated with check (
  employee_id = auth.uid()
  and not exists (select 1 from public.time_entries t where t.employee_id = auth.uid() and t.clock_out is null)
);

create policy "employee clocks out own record or manager edits" on public.time_entries
for update to authenticated using (
  (employee_id = auth.uid() and clock_out is null)
  or public.is_portal_manager()
) with check (
  employee_id = auth.uid() or public.is_portal_manager()
);

-- No client-side deletes: preserve audit trail of attendance records.
revoke delete on public.time_entries from authenticated;
grant select, insert, update on public.time_entries to authenticated;
grant select, update on public.profiles to authenticated;

-- Create profile rows manually after inviting users via Supabase Auth.
-- Example (replace values; UUID is the user's auth.users.id):
-- insert into public.profiles(id, full_name, email, role, hourly_rate)
-- values ('AUTH-USER-UUID', 'Manager Name', 'manager@example.com', 'manager', 15.00);
