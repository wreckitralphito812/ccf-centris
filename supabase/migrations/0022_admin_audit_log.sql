-- CCF Centris — admin activity log (Adrian, 2026-12-03).
--
-- The shared admin code became one password per admin, so every change made
-- in /admin can be put down to a person and shown to the whole team on
-- /admin/activity. The log is append-only: the server can add and read
-- entries but not change or delete them, and the anon key can't see it.

create table admin_audit_log (
  id           uuid primary key default gen_random_uuid(),
  at           timestamptz not null default now(),
  admin_id     text not null check (char_length(admin_id) between 1 and 80),
  admin_name   text not null check (char_length(admin_name) between 1 and 80),
  action       text not null check (char_length(action) between 1 and 60),
  summary      text not null check (char_length(summary) between 1 and 500),
  target_type  text check (char_length(target_type) <= 60),
  target_id    text check (char_length(target_id) <= 120),
  details      jsonb not null default '{}'
);

create index on admin_audit_log (at desc);
create index on admin_audit_log (admin_id, at desc);

alter table admin_audit_log enable row level security;
revoke all on admin_audit_log from anon, authenticated, service_role;
grant select, insert on admin_audit_log to service_role;
