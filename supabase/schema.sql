-- Chicking Wellingborough staff portal
-- Full schema for Supabase SQL Editor.
-- Review existing data/backups before replacing policies or running on a live system.

create extension if not exists pgcrypto;

-- 1. Tables
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  email text not null unique,
  role text not null default 'employee'
    check (role in ('employee', 'manager')),
  hourly_rate numeric(8,2) not null default 12.21
    check (hourly_rate >= 0),
  created_at timestamptz not null default now()
);

create table if not exists public.time_entries (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.profiles(id) on delete cascade,
  clock_in timestamptz not null default now(),
  clock_out timestamptz,
  created_at timestamptz not null default now(),
  constraint valid_clock_period
    check (clock_out is null or clock_out > clock_in)
);

create index if not exists time_entries_employee_clockin_idx
  on public.time_entries(employee_id, clock_in desc);

-- A user can never have more than one open shift.
create unique index if not exists one_active_shift_per_employee
  on public.time_entries(employee_id)
  where clock_out is null;

-- 2. Manager check function (avoids recursive profile RLS checks)
create or replace function public.is_portal_manager()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = auth.uid()
      and p.role = 'manager'
  );
$$;

revoke all on function public.is_portal_manager() from public;
grant execute on function public.is_portal_manager() to authenticated;

-- 3. Automatically create an employee profile when Auth creates a user.
-- Public sign-ups are ALWAYS employees. Never trust a client-supplied role.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (
    id,
    full_name,
    email,
    role,
    hourly_rate
  )
  values (
    new.id,
    coalesce(
      nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
      split_part(coalesce(new.email, ''), '@', 1)
    ),
    coalesce(new.email, ''),
    'employee',
    12.21
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;

create trigger on_auth_user_created
after insert on auth.users
for each row
execute function public.handle_new_user();

-- 4. Backfill Auth users who do not yet have a profile.
-- Existing profiles and their manager roles are not overwritten.
