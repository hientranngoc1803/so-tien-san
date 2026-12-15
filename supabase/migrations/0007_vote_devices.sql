alter table poll_votes add column if not exists device_id text;
alter table poll_votes add column if not exists device_label text;
alter table poll_votes add column if not exists ip text;

create table if not exists vote_devices (
  id text primary key,
  label text,
  shared boolean not null default false,
  first_seen timestamptz not null default now(),
  last_seen timestamptz not null default now(),
  last_ip text
);

create table if not exists device_confirmations (
  poll_id uuid not null references polls(id) on delete cascade,
  player_id uuid not null references players(id) on delete cascade,
  device_id text not null references vote_devices(id) on delete cascade,
  confirmed_at timestamptz not null default now(),
  primary key (poll_id, player_id)
);
create index if not exists device_confirmations_device on device_confirmations (device_id);

alter table vote_devices enable row level security;
alter table device_confirmations enable row level security;
revoke all on vote_devices, device_confirmations from anon, authenticated;
grant select, insert, update, delete on vote_devices, device_confirmations to service_role;
