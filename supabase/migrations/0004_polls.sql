alter table session_templates add column if not exists start_time text check (start_time is null or start_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$');
alter table session_templates add column if not exists vote_auto boolean not null default false;
alter table session_templates add column if not exists vote_lead_days smallint not null default 2 check (vote_lead_days between 0 and 6);
alter table session_templates add column if not exists vote_close_hours smallint not null default 3 check (vote_close_hours between 0 and 72);

create table if not exists polls (
  id uuid primary key default gen_random_uuid(),
  template_id uuid references session_templates(id) on delete set null,
  session_date date not null,
  start_time text check (start_time is null or start_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  title text,
  note text,
  closes_at timestamptz,
  status text not null default 'open' check (status in ('open', 'locked', 'done', 'cancelled')),
  session_id uuid references sessions(id) on delete set null,
  created_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (template_id, session_date)
);
create index if not exists polls_date on polls (session_date);

create table if not exists poll_votes (
  poll_id uuid not null references polls(id) on delete cascade,
  player_id uuid not null references players(id),
  answer text not null check (answer in ('yes', 'no')),
  guests_m smallint not null default 0 check (guests_m between 0 and 10),
  guests_f smallint not null default 0 check (guests_f between 0 and 10),
  updated_by text,
  updated_at timestamptz not null default now(),
  primary key (poll_id, player_id)
);

alter table polls enable row level security;
alter table poll_votes enable row level security;
revoke all on polls, poll_votes from anon, authenticated;
grant select, insert, update, delete on polls, poll_votes to service_role;
