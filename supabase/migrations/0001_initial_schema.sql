-- UniFlow initial schema (Ticket #5 foundation for #6-#18)
-- Privacy invariant: NEVER store email/message subjects, full bodies, HTML, or attachments.
-- Security invariant: RLS enabled on every table with no anon/public policies; all access goes through the Next.js server with service_role.

create table if not exists app_meta (
  key text primary key,
  value text not null,
  updated_at timestamptz not null default now()
);

insert into app_meta (key, value)
values ('schema_version', '0001')
on conflict (key) do nothing;

create table if not exists users (
  id text primary key,
  google_sub text unique,
  email text,
  name text,
  is_demo boolean not null default false,
  demo_ai_calls integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists connections (
  id text primary key,
  user_id text not null references users(id) on delete cascade,
  source text not null,
  account_email text not null,
  status text not null,
  encrypted_refresh_token text not null,
  encrypted_access_token text,
  token_expires_at timestamptz,
  last_synced_at timestamptz,
  last_sync_error text,
  sync_locked_until timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, source)
);

create index if not exists idx_connections_status on connections (status);

create table if not exists schedule_items (
  id text primary key,
  user_id text not null references users(id) on delete cascade,
  kind text not null,
  status text not null,
  title text not null,
  course text,
  date text,
  start_time text,
  end_time text,
  location text,
  priority text not null default 'medium',
  is_cancelled boolean not null default false,
  is_recurring boolean not null default false,
  is_new boolean not null default false,
  draft_change_note text,
  review_reasons jsonb not null default '[]'::jsonb,
  citations jsonb not null default '[]'::jsonb,
  field_timestamps jsonb not null default '{}'::jsonb,
  pending_update jsonb,
  dismissed_updates jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_schedule_items_user_status on schedule_items (user_id, status);

create table if not exists processed_notices (
  user_id text not null references users(id) on delete cascade,
  notice_key text not null,
  source text not null,
  external_id text not null,
  sent_at timestamptz not null,
  outcome text not null,
  created_at timestamptz not null default now(),
  primary key (user_id, notice_key)
);

create table if not exists filtered_notices (
  id text primary key,
  user_id text not null references users(id) on delete cascade,
  notice_key text not null,
  source text not null,
  external_id text not null,
  sent_at timestamptz not null,
  reason text not null,
  web_url text,
  created_at timestamptz not null default now(),
  unique (user_id, notice_key)
);

create index if not exists idx_filtered_notices_user_sent on filtered_notices (user_id, sent_at desc);

create table if not exists notice_retries (
  user_id text not null references users(id) on delete cascade,
  notice_key text not null,
  attempts integer not null default 0,
  last_error text,
  updated_at timestamptz not null default now(),
  primary key (user_id, notice_key)
);

create table if not exists split_blocks (
  user_id text not null references users(id) on delete cascade,
  item_id text not null,
  notice_key text not null,
  created_at timestamptz not null default now(),
  primary key (user_id, item_id, notice_key)
);

create table if not exists push_subscriptions (
  id text primary key,
  user_id text not null references users(id) on delete cascade,
  endpoint text not null,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now(),
  unique (user_id, endpoint)
);

-- Atomic sync lock for concurrent cron / manual sync safety (#13, #15)
create or replace function acquire_connection_sync_lock(
  p_connection_id text,
  p_ttl_ms integer,
  p_now timestamptz
) returns boolean
language plpgsql
security definer
as $$
declare
  v_updated integer;
begin
  update connections
  set sync_locked_until = p_now + make_interval(secs => greatest(p_ttl_ms, 1000) / 1000.0),
      updated_at = p_now
  where id = p_connection_id
    and (sync_locked_until is null or sync_locked_until <= p_now);

  get diagnostics v_updated = row_count;
  return v_updated > 0;
end;
$$;

-- Atomic demo AI call rate limiter (#6, #17)
create or replace function increment_demo_ai_calls(
  p_user_id text,
  p_limit integer
) returns table (allowed boolean, count integer)
language plpgsql
security definer
as $$
declare
  v_new_count integer;
  v_current integer;
begin
  update users
  set demo_ai_calls = demo_ai_calls + 1
  where id = p_user_id
    and demo_ai_calls < p_limit
  returning demo_ai_calls into v_new_count;

  if found then
    return query select true, v_new_count;
    return;
  end if;

  select demo_ai_calls into v_current from users where id = p_user_id;
  return query select false, coalesce(v_current, p_limit);
end;
$$;

-- Enforce server-only access by enabling RLS with zero anon/authenticated policies
alter table app_meta enable row level security;
alter table users enable row level security;
alter table connections enable row level security;
alter table schedule_items enable row level security;
alter table processed_notices enable row level security;
alter table filtered_notices enable row level security;
alter table notice_retries enable row level security;
alter table split_blocks enable row level security;
alter table push_subscriptions enable row level security;
