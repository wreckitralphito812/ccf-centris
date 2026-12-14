-- CCF Centris — admin accounts in the database (Adrian, 2026-12-14).
--
-- Admins were only listed in the ADMIN_ACCOUNTS setting in Vercel, so adding
-- one meant someone with Vercel access editing it and redeploying. Now a
-- signed-in admin adds or removes admins at /admin/admins. ADMIN_ACCOUNTS
-- still works alongside this table as the fallback, so nobody is locked out
-- if this table is empty or can't be read.
--
-- Only scrypt hashes of passwords are stored, never the passwords. Server
-- only: the anon key can't see it. Adding and removing are both logged in
-- admin_audit_log.

create table admin_accounts (
  -- From the name, e.g. "isaac-nepomuceno"; goes in the sign-in cookie and the log.
  id               text primary key check (id ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(id) <= 80),
  name             text not null check (char_length(btrim(name)) between 2 and 80),
  password_hash    text not null check (password_hash ~ '^scrypt\.[0-9a-f]{32}\.[0-9a-f]{64}$'),
  created_at       timestamptz not null default now(),
  created_by_id    text check (char_length(created_by_id) <= 80),
  created_by_name  text check (char_length(created_by_name) <= 80)
);

alter table admin_accounts enable row level security;
revoke all on admin_accounts from anon, authenticated, service_role;
grant select, insert, delete on admin_accounts to service_role;
