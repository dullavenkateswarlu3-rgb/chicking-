# Chicking Wellingborough Staff Portal

A React + Vite staff time-clock portal backed by Supabase Authentication and Postgres. Includes employee sign-in, clock-in/out, personal shift history, manager view of staff timesheets, hourly-rate gross-pay estimates, and CSV export.

## Important before using for real payroll

This is a starter implementation, not a deployed or independently audited payroll product. Test it with dummy accounts first. Manager accounts must be provisioned by a trusted owner. Gross pay is a simple hours × hourly rate estimate; it does not handle UK tax, National Insurance, holiday pay, pension, statutory breaks, overtime rules, or payroll submissions. Review all hours and wage calculations before paying staff. Keep a separate approved payroll process.

## 1. Create the database/auth project

1. Create a project at https://supabase.com/.
2. In the Supabase project, open **SQL Editor** and run all of `supabase/schema.sql`.
3. In **Project Settings → API**, copy the Project URL and anon/public key.
4. Copy `.env.example` to `.env` and fill in:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
5. Never put a Supabase `service_role` key in this app or commit `.env` to source control.

## 2. Install and run locally

Requires Node.js 20 or newer.

```bash
npm install
cp .env.example .env
# Edit .env with your Supabase URL and anon key
npm run dev
```

Open the local URL Vite prints.

## 3. Create the first manager safely

1. In Supabase → Authentication → Users, choose **Add user** and create the manager login.
2. Copy that user's UUID.
3. In SQL Editor run this, replacing all sample values:

```sql
insert into public.profiles (id, full_name, email, role, hourly_rate)
values ('AUTH-USER-UUID', 'Manager Name', 'manager@example.com', 'manager', 0);
```

4. Sign in to the portal with that manager account.

## 4. Add employees

For each employee:
1. Create/invite their user in Supabase → Authentication → Users.
2. Copy their Auth user UUID.
3. Insert their profile using SQL Editor:

```sql
insert into public.profiles (id, full_name, email, role, hourly_rate)
values ('AUTH-USER-UUID', 'Employee Name', 'employee@example.com', 'employee', 12.21);
```

Set each employee's actual agreed hourly rate. The example rate is only a placeholder; check the current legal minimum wage for the employee's age/apprentice status and the rate agreed with them.

## 5. Deploy

You can deploy the Vite project to Vercel or Netlify:
1. Push this folder to a private GitHub repository.
2. Import the repository into Vercel/Netlify.
3. Add the two `VITE_SUPABASE_*` environment variables in the hosting dashboard.
4. Set the build command to `npm run build` and output folder to `dist`.
5. Deploy, then configure the deployed URL in Supabase Authentication → URL Configuration (Site URL and allowed redirect URLs).

The public URL is created by your hosting provider; this project has not been deployed by this download.

## Current included functionality

- Separate employee and manager roles.
- Supabase email/password sign-in.
- Employee clock-in and clock-out.
- Prevention of a second open shift via database policy.
- Employee sees own shift history and total recorded hours.
- Manager sees staff records and can export completed shifts to CSV.
- Manager view estimates gross pay from stored hourly rate.

## Recommended next production steps

- Add a secure manager-only employee invitation workflow using a Supabase Edge Function (service-role key only in server-side secrets).
- Add breaks, missed-punch correction requests, manager approval/locking, audit log, pay-period filters, overtime settings, and downloadable payroll report.
- Add optional PIN/kiosk mode only after deciding how shared devices will be secured.
- Review UK GDPR, employee privacy notice, retention periods, access controls, and payroll requirements before launch.
