do $$
declare
  t_tue uuid; owner uuid; minh uuid; s uuid;
begin
  if not exists (select 1 from sessions where created_by = 'seed') then
    raise exception 'Seed 0006 dừng: DB này không có dữ liệu của seed 0001. Chỉ chạy trên DB test.';
  end if;
  if exists (select 1 from sessions where created_by = 'seed' and title = 'Tối thứ 3 có vãng lai') then
    raise exception 'Seed 0006 dừng: đã chạy trước đó.';
  end if;

  select id into t_tue from session_templates where name = 'Tối thứ 3' and created_by = 'seed';
  select id into owner from players where is_court_owner;
  select id into minh from players where display_name = 'Minh';
  if t_tue is null or owner is null or minh is null then
    raise exception 'Seed 0006 dừng: thiếu dữ liệu của seed 0001.';
  end if;

  insert into sessions (session_date, title, status, female_mode, female_value, template_id, created_by)
  values (current_date, 'Tối thứ 3 có vãng lai', 'draft', 'discount', 20000, t_tue, 'seed')
  returning id into s;

  insert into session_participants (session_id, pkey, player_id, gender)
  select s, 'p:' || pl.id, pl.id, pl.gender
  from players pl
  where pl.display_name in ('Tuấn', 'Minh', 'Hùng', 'Quang', 'Đức', 'Lan', 'Hà');

  insert into session_participants (session_id, pkey, host_player_id, guest_label, gender, fixed_share) values
    (s, 'g:' || owner || ':m0', owner, 'Vãng lai', 'M', 80000),
    (s, 'g:' || owner || ':m1', owner, 'Vãng lai', 'M', 70000),
    (s, 'g:' || owner || ':f0', owner, 'Vãng lai', 'F', 60000),
    (s, 'g:' || minh || ':m0', minh, 'Bạn Minh', 'M', null);

  insert into session_items (session_id, position, kind, label, amount) values
    (s, 0, 'shared', 'Tiền sân', 360000),
    (s, 1, 'shared', 'Cầu', 120000);
end $$;
