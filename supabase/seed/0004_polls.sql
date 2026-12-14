do $$
declare
  t_tue uuid; t_sat uuid; s2 uuid;
  d_tue date; d_sat date;
  p_tue uuid; p_sat uuid; p_done uuid; p_cancel uuid;
begin
  if not exists (select 1 from sessions where created_by = 'seed') then
    raise exception 'Seed 0004 dừng: DB này không có dữ liệu của seed 0001. Chỉ chạy trên DB test.';
  end if;
  if exists (select 1 from polls where created_by = 'seed') then
    raise exception 'Seed 0004 dừng: đã chạy trước đó.';
  end if;

  select id into t_tue from session_templates where name = 'Tối thứ 3' and created_by = 'seed';
  select id into t_sat from session_templates where name = 'Chiều thứ 7' and created_by = 'seed';
  select id into s2 from sessions where session_date = '2026-12-01' and created_by = 'seed';
  if t_tue is null or t_sat is null or s2 is null then
    raise exception 'Seed 0004 dừng: thiếu mẫu buổi hoặc buổi của seed 0001.';
  end if;

  d_tue := current_date + 1 + ((2 - extract(dow from current_date + 1)::int + 7) % 7);
  d_sat := current_date + 1 + ((6 - extract(dow from current_date + 1)::int + 7) % 7);

  insert into polls (template_id, session_date, start_time, title, closes_at, status, created_by)
  values (t_tue, d_tue, '19:00', 'Tối thứ 3', (d_tue + time '19:00') at time zone 'Asia/Ho_Chi_Minh' - interval '3 hours', 'open', 'seed')
  on conflict (template_id, session_date) do nothing;
  select id into p_tue from polls where template_id = t_tue and session_date = d_tue;

  insert into polls (template_id, session_date, start_time, title, note, closes_at, status, created_by)
  values (t_sat, d_sat, '15:00', 'Chiều thứ 7', 'Sân 3, ai có cầu dư mang theo', (d_sat + time '15:00') at time zone 'Asia/Ho_Chi_Minh' - interval '3 hours', 'open', 'seed')
  on conflict (template_id, session_date) do nothing;
  select id into p_sat from polls where template_id = t_sat and session_date = d_sat;

  insert into polls (template_id, session_date, start_time, title, closes_at, status, session_id, created_by, created_at)
  values (t_tue, '2026-12-01', '19:00', 'Tối thứ 3', '2026-12-01 16:00+07', 'done', s2, 'seed', '2026-11-29 07:00+07')
  returning id into p_done;

  insert into polls (template_id, session_date, start_time, title, note, closes_at, status, created_by, created_at)
  values (t_sat, '2026-11-28', '15:00', 'Chiều thứ 7', 'Nghỉ do sân bảo trì', '2026-11-28 12:00+07', 'cancelled', 'seed', '2026-11-26 07:00+07')
  returning id into p_cancel;

  insert into poll_votes (poll_id, player_id, answer, guests_m, guests_f, updated_by)
  select v.poll_id, pl.id, v.answer, v.gm, v.gf, coalesce(v.by_admin, 'nguoi-choi:' || pl.short_code)
  from (values
    (p_tue, 'Minh', 'yes', 0, 0, null),
    (p_tue, 'Hùng', 'yes', 1, 0, null),
    (p_tue, 'Lan', 'yes', 0, 0, null),
    (p_tue, 'Hà', 'yes', 0, 1, null),
    (p_tue, 'Quang', 'no', 0, 0, null),
    (p_tue, 'Mai', 'yes', 0, 0, 'quan-ly:seed'),
    (p_sat, 'Quang', 'yes', 0, 0, null),
    (p_sat, 'Đức', 'yes', 0, 0, null),
    (p_sat, 'Trang', 'no', 0, 0, null),
    (p_done, 'Tuấn', 'yes', 0, 0, null),
    (p_done, 'Minh', 'yes', 0, 0, null),
    (p_done, 'Hùng', 'yes', 1, 0, null),
    (p_done, 'Đức', 'yes', 0, 0, null),
    (p_done, 'Lan', 'yes', 0, 0, null),
    (p_done, 'Mai', 'yes', 0, 0, null),
    (p_done, 'Quang', 'no', 0, 0, null),
    (p_done, 'Hà', 'no', 0, 0, null),
    (p_cancel, 'Hùng', 'yes', 0, 0, null),
    (p_cancel, 'Hà', 'yes', 0, 0, null)
  ) as v(poll_id, name, answer, gm, gf, by_admin)
  join players pl on pl.display_name = v.name
  on conflict (poll_id, player_id) do nothing;
end $$;
