do $$
declare
  t_tue uuid;
  p_tue uuid;
  p_full uuid;
  d_full date := current_date + 3;
  base timestamptz := now() - interval '2 hours';
begin
  if not exists (select 1 from sessions where created_by = 'seed') then
    raise exception 'Seed 0005 dừng: DB này không có dữ liệu của seed 0001. Chỉ chạy trên DB test.';
  end if;
  if exists (select 1 from polls where created_by = 'seed' and title = 'Buổi bù') then
    raise exception 'Seed 0005 dừng: đã chạy trước đó.';
  end if;

  select id into t_tue from session_templates where name = 'Tối thứ 3' and created_by = 'seed';
  if t_tue is null then
    raise exception 'Seed 0005 dừng: thiếu mẫu buổi của seed 0001.';
  end if;
  update session_templates set vote_max_slots = 12 where id = t_tue;

  select id into p_tue from polls
  where template_id = t_tue and status = 'open' and session_date >= current_date
  order by session_date limit 1;
  if p_tue is not null then
    update polls set max_slots = 6 where id = p_tue;
    update poll_votes v set
      yes_at = base + x.m * interval '1 minute',
      guests_m_at = case when v.guests_m > 0 then array_fill(base + (x.m + 1) * interval '1 minute', array[v.guests_m]) else '{}' end,
      guests_f_at = case when v.guests_f > 0 then array_fill(base + (x.m + 1) * interval '1 minute', array[v.guests_f]) else '{}' end
    from players pl, (values ('Minh', 1), ('Hùng', 2), ('Lan', 4), ('Hà', 6), ('Mai', 8)) as x(name, m)
    where v.poll_id = p_tue and v.answer = 'yes' and pl.id = v.player_id and pl.display_name = x.name;
  end if;

  insert into polls (session_date, start_time, title, note, closes_at, status, max_slots, created_by)
  values (d_full, '18:00', 'Buổi bù', 'Sân nhỏ, tối đa 6 người', (d_full + time '18:00') at time zone 'Asia/Ho_Chi_Minh' - interval '3 hours', 'open', 6, 'seed')
  returning id into p_full;

  insert into poll_votes (poll_id, player_id, answer, guests_m, guests_f, yes_at, guests_m_at, guests_f_at, updated_by, updated_at)
  select p_full, pl.id, 'yes', x.gm, x.gf,
    base + x.m * interval '1 minute',
    case when x.gm > 0 then array[base + (x.m + 1) * interval '1 minute'] else '{}' end,
    case when x.gf > 0 then array[base + (x.m + 1) * interval '1 minute'] else '{}' end,
    'nguoi-choi:' || pl.short_code,
    base + (x.m + 1) * interval '1 minute'
  from (values ('Minh', 1, 0, 0), ('Hùng', 2, 1, 0), ('Lan', 4, 0, 0), ('Quang', 5, 0, 0), ('Đức', 6, 0, 0), ('Hà', 7, 0, 1), ('Mai', 9, 0, 0)) as x(name, m, gm, gf)
  join players pl on pl.display_name = x.name;

  insert into poll_votes (poll_id, player_id, answer, updated_by)
  select p_full, pl.id, 'no', 'nguoi-choi:' || pl.short_code
  from players pl where pl.display_name = 'Trang';
end $$;
