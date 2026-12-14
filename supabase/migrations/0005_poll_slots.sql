alter table session_templates add column if not exists vote_max_slots smallint check (vote_max_slots is null or vote_max_slots between 1 and 200);

alter table polls add column if not exists max_slots smallint check (max_slots is null or max_slots between 1 and 200);
alter table polls add column if not exists locked_at timestamptz;

alter table poll_votes add column if not exists yes_at timestamptz;
alter table poll_votes add column if not exists guests_m_at timestamptz[] not null default '{}';
alter table poll_votes add column if not exists guests_f_at timestamptz[] not null default '{}';

update poll_votes set yes_at = updated_at where answer = 'yes' and yes_at is null;
update poll_votes set guests_m_at = array_fill(updated_at, array[guests_m]) where guests_m > 0 and cardinality(guests_m_at) = 0;
update poll_votes set guests_f_at = array_fill(updated_at, array[guests_f]) where guests_f > 0 and cardinality(guests_f_at) = 0;
update polls set locked_at = updated_at where status in ('locked', 'done') and locked_at is null;
