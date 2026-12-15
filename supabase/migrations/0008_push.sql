create table if not exists push_subscriptions (
  endpoint text primary key,
  p256dh text not null,
  auth text not null,
  player_id uuid not null references players(id) on delete cascade,
  device_id text,
  device_label text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_ok_at timestamptz
);
create index if not exists push_subscriptions_player on push_subscriptions (player_id);

create table if not exists push_log (
  poll_id uuid not null references polls(id) on delete cascade,
  kind text not null check (kind in ('open', 'locked', 'cancelled')),
  sent_at timestamptz not null default now(),
  primary key (poll_id, kind)
);

alter table push_subscriptions enable row level security;
alter table push_log enable row level security;
revoke all on push_subscriptions, push_log from anon, authenticated;
grant select, insert, update, delete on push_subscriptions, push_log to service_role;
