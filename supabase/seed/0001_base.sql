do $$
declare
  v_admin text := lower('EMAIL_CUA_BAN@gmail.com');
  tuan uuid; minh uuid; hung uuid; quang uuid; duc uuid; son uuid;
  lan uuid; ha uuid; mai uuid; trang uuid;
  t_tue uuid; t_sat uuid;
  s1 uuid; s2 uuid; s3 uuid; s4 uuid;
begin
  if exists (select 1 from players) then
    raise exception 'Seed 0001 dừng: DB đã có người chơi. Chỉ chạy trên DB test trống.';
  end if;
  if v_admin = 'email_cua_ban@gmail.com' then
    raise exception 'Seed 0001 dừng: hãy sửa email admin ở dòng v_admin trước khi chạy.';
  end if;

  insert into players (display_name, gender, is_court_owner) values ('Tuấn', 'M', true) returning id into tuan;
  insert into players (display_name, gender) values ('Minh', 'M') returning id into minh;
  insert into players (display_name, gender) values ('Hùng', 'M') returning id into hung;
  insert into players (display_name, gender) values ('Quang', 'M') returning id into quang;
  insert into players (display_name, gender) values ('Đức', 'M') returning id into duc;
  insert into players (display_name, gender) values ('Lan', 'F') returning id into lan;
  insert into players (display_name, gender) values ('Hà', 'F') returning id into ha;
  insert into players (display_name, gender) values ('Mai', 'F') returning id into mai;
  insert into players (display_name, gender) values ('Trang', 'F') returning id into trang;
  insert into players (display_name, gender, is_active) values ('Sơn', 'M', false) returning id into son;

  insert into admins (email) values (v_admin) on conflict (email) do nothing;

  insert into session_templates (name, weekday, female_mode, female_value, player_ids, items, start_time, vote_auto, vote_lead_days, vote_close_hours, created_by)
  values ('Tối thứ 3', 2, 'discount', 20000, array[tuan, minh, hung, quang, duc, lan, ha, mai],
    jsonb_build_array(
      jsonb_build_object('label', 'Tiền sân', 'amount', 360000, 'paidBy', null),
      jsonb_build_object('label', 'Cầu', 'amount', 120000, 'paidBy', null)),
    '19:00', true, 2, 3, 'seed')
  returning id into t_tue;

  insert into session_templates (name, weekday, female_mode, female_value, player_ids, items, start_time, vote_auto, vote_lead_days, vote_close_hours, created_by)
  values ('Chiều thứ 7', 6, 'fixed', 50000, array[tuan, hung, quang, duc, ha, trang],
    jsonb_build_array(
      jsonb_build_object('label', 'Tiền sân', 'amount', 300000, 'paidBy', null),
      jsonb_build_object('label', 'Cầu', 'amount', null, 'paidBy', quang)),
    '15:00', false, 2, 3, 'seed')
  returning id into t_sat;

  insert into sessions (session_date, title, status, female_mode, female_value, male_share, female_share, shared_total, total_due, rounding_diff, explanation, court_owner_id, template_id, created_by, closed_by, closed_at, created_at, updated_at)
  values ('2026-11-24', 'Tối thứ 3', 'closed', 'discount', 20000, 74000, 54000, 480000, 478000, -2000,
    array['(480.000 đ + 2 nữ × 20.000 đ) ÷ 7 người = 74.286 đ tạm tính.', 'Mức thu 74.000 đ/nam, 54.000 đ/nữ.', 'Chủ sân bù 2.000 đ.'],
    tuan, t_tue, 'seed', 'seed', '2026-11-24 22:00+07', '2026-11-24 22:00+07', '2026-11-24 22:00+07')
  returning id into s1;
  insert into session_participants (session_id, pkey, player_id, gender, share_amount)
  select s1, 'p:' || x.id, x.id, x.g, case x.g when 'M' then 74000 else 54000 end
  from (values (tuan, 'M'), (minh, 'M'), (hung, 'M'), (quang, 'M'), (duc, 'M'), (lan, 'F'), (ha, 'F')) as x(id, g);
  insert into session_items (session_id, position, kind, label, amount, paid_by_player_id) values
    (s1, 0, 'shared', 'Tiền sân', 360000, null),
    (s1, 1, 'shared', 'Cầu', 120000, minh);

  insert into sessions (session_date, title, status, female_mode, female_value, male_share, female_share, shared_total, total_due, rounding_diff, explanation, court_owner_id, template_id, created_by, closed_by, closed_at, created_at, updated_at)
  values ('2026-12-01', 'Tối thứ 3', 'closed', 'discount', 20000, 74000, 54000, 480000, 568000, -2000,
    array['(480.000 đ + 2 nữ × 20.000 đ) ÷ 7 người = 74.286 đ tạm tính.', 'Mức thu 74.000 đ/nam, 54.000 đ/nữ.', 'Nước: 60.000 đ ÷ 3 người = 20.000 đ tạm tính, thu 20.000 đ/người.', 'Chủ sân bù 2.000 đ.'],
    tuan, t_tue, 'seed', 'seed', '2026-12-01 22:00+07', '2026-12-01 22:00+07', '2026-12-01 22:00+07')
  returning id into s2;
  insert into session_participants (session_id, pkey, player_id, gender, share_amount)
  select s2, 'p:' || x.id, x.id, x.g, case x.g when 'M' then 74000 else 54000 end
  from (values (tuan, 'M'), (minh, 'M'), (hung, 'M'), (duc, 'M'), (lan, 'F'), (mai, 'F')) as x(id, g);
  insert into session_participants (session_id, pkey, host_player_id, guest_label, gender, share_amount)
  values (s2, 'g:' || hung || ':m0', hung, 'Bạn Hùng', 'M', 74000);
  insert into session_items (session_id, position, kind, label, amount, paid_by_player_id, member_keys, target_player_id, per_person) values
    (s2, 0, 'shared', 'Tiền sân', 360000, null, '{}', null, null),
    (s2, 1, 'shared', 'Cầu', 120000, null, '{}', null, null),
    (s2, 2, 'group', 'Nước', 60000, hung, array['p:' || minh, 'p:' || hung, 'g:' || hung || ':m0'], null, 20000),
    (s2, 3, 'personal', 'Quấn cán', 30000, null, '{}', duc, null);

  insert into sessions (session_date, title, status, female_mode, female_value, male_share, female_share, shared_total, total_due, rounding_diff, explanation, court_owner_id, template_id, created_by, closed_by, closed_at, created_at, updated_at)
  values ('2026-12-05', 'Chiều thứ 7', 'closed', 'fixed', 50000, 73000, 50000, 390000, 392000, 2000,
    array['(390.000 đ − 2 nữ × 50.000 đ) ÷ 4 nam = 72.500 đ tạm tính.', 'Mức thu 73.000 đ/nam, 50.000 đ/nữ.', 'Chủ sân nhận chênh lệch 2.000 đ.'],
    tuan, t_sat, 'seed', 'seed', '2026-12-05 18:00+07', '2026-12-05 18:00+07', '2026-12-05 18:00+07')
  returning id into s3;
  insert into session_participants (session_id, pkey, player_id, gender, share_amount)
  select s3, 'p:' || x.id, x.id, x.g, case x.g when 'M' then 73000 else 50000 end
  from (values (tuan, 'M'), (hung, 'M'), (quang, 'M'), (duc, 'M'), (ha, 'F'), (trang, 'F')) as x(id, g);
  insert into session_items (session_id, position, kind, label, amount, paid_by_player_id) values
    (s3, 0, 'shared', 'Tiền sân', 300000, null),
    (s3, 1, 'shared', 'Cầu', 90000, quang);

  insert into sessions (session_date, title, status, female_mode, female_value, template_id, created_by, created_at, updated_at)
  values ('2026-12-12', 'Chiều thứ 7', 'draft', 'fixed', 50000, t_sat, 'seed', '2026-12-12 18:00+07', '2026-12-12 18:00+07')
  returning id into s4;
  insert into session_participants (session_id, pkey, player_id, gender)
  select s4, 'p:' || x.id, x.id, x.g
  from (values (tuan, 'M'), (hung, 'M'), (quang, 'M'), (ha, 'F')) as x(id, g);
  insert into session_items (session_id, position, kind, label, amount, paid_by_player_id) values
    (s4, 0, 'shared', 'Tiền sân', 300000, null),
    (s4, 1, 'shared', 'Cầu', 90000, null);

  insert into transactions (client_request_id, player_id, kind, amount, counterparty_player_id, txn_date, public_note, created_by, created_at) values
    ('seed-0001-01', lan, 'opening', 100000, null, '2026-11-20', 'Dư từ sổ cũ', 'seed', '2026-11-20 09:00+07'),
    ('seed-0001-02', mai, 'opening', -50000, null, '2026-11-20', 'Nợ từ sổ cũ', 'seed', '2026-11-20 09:00+07'),
    ('seed-0001-03', son, 'opening', 20000, null, '2026-11-20', null, 'seed', '2026-11-20 09:00+07'),
    ('seed-0001-04', minh, 'payment', 200000, null, '2026-11-25', null, 'seed', '2026-11-25 08:00+07'),
    ('seed-0001-05', ha, 'payment', 54000, null, '2026-11-25', null, 'seed', '2026-11-25 08:30+07'),
    ('seed-0001-06', duc, 'transfer', 74000, quang, '2026-11-26', 'Quang trả hộ buổi 24/11', 'seed', '2026-11-26 10:00+07'),
    ('seed-0001-07', hung, 'payment', 150000, null, '2026-12-02', null, 'seed', '2026-12-02 09:00+07');
  insert into transactions (client_request_id, player_id, kind, amount, txn_date, created_by, created_at, voided_at, voided_by, void_reason)
  values ('seed-0001-08', duc, 'payment', 100000, '2026-12-03', 'seed', '2026-12-03 09:00+07', '2026-12-03 09:05+07', 'seed', 'Nhập nhầm người');
end $$;
