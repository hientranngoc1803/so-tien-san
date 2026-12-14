alter table session_participants add column if not exists fixed_share bigint check (fixed_share is null or fixed_share >= 0);

create or replace function save_session(p jsonb, p_actor text, p_close boolean) returns uuid
language plpgsql as $$
declare
  v_id uuid;
  v_status text;
  v_owner uuid;
  r jsonb;
begin
  if p ? 'id' and nullif(p->>'id', '') is not null then
    v_id := (p->>'id')::uuid;
    select status into v_status from sessions where id = v_id for update;
    if not found then
      raise exception 'Không tìm thấy buổi';
    end if;
    if v_status = 'closed' then
      raise exception 'Buổi đã chốt, cần mở lại trước khi sửa';
    end if;
  else
    insert into sessions (session_date, created_by) values ((p->>'session_date')::date, p_actor) returning id into v_id;
  end if;

  update sessions set
    session_date = (p->>'session_date')::date,
    title = nullif(trim(p->>'title'), ''),
    female_mode = coalesce(p->>'female_mode', 'discount'),
    female_value = coalesce((p->>'female_value')::bigint, 0),
    override_male = (p->>'override_male')::bigint,
    override_female = (p->>'override_female')::bigint,
    override_reason = nullif(trim(p->>'override_reason'), ''),
    internal_note = nullif(p->>'internal_note', ''),
    updated_at = now()
  where id = v_id;

  delete from session_participants where session_id = v_id;
  delete from session_items where session_id = v_id;

  for r in select * from jsonb_array_elements(coalesce(p->'participants', '[]'::jsonb)) loop
    insert into session_participants (session_id, pkey, player_id, host_player_id, guest_label, gender, share_amount, fixed_share)
    values (
      v_id,
      r->>'pkey',
      nullif(r->>'player_id', '')::uuid,
      nullif(r->>'host_player_id', '')::uuid,
      nullif(r->>'guest_label', ''),
      r->>'gender',
      (r->>'share_amount')::bigint,
      (r->>'fixed_share')::bigint
    );
  end loop;

  for r in select * from jsonb_array_elements(coalesce(p->'items', '[]'::jsonb)) loop
    insert into session_items (session_id, position, kind, label, amount, paid_by_player_id, member_keys, target_player_id, per_person)
    values (
      v_id,
      coalesce((r->>'position')::int, 0),
      r->>'kind',
      r->>'label',
      (r->>'amount')::bigint,
      nullif(r->>'paid_by_player_id', '')::uuid,
      coalesce(array(select jsonb_array_elements_text(r->'member_keys')), '{}'),
      nullif(r->>'target_player_id', '')::uuid,
      (r->>'per_person')::bigint
    );
  end loop;

  if p_close then
    select id into v_owner from players where is_court_owner limit 1;
    update sessions set
      status = 'closed',
      male_share = (p->'result'->>'male_share')::bigint,
      female_share = (p->'result'->>'female_share')::bigint,
      is_manual_override = coalesce((p->'result'->>'is_manual_override')::boolean, false),
      shared_total = coalesce((p->'result'->>'shared_total')::bigint, 0),
      total_due = coalesce((p->'result'->>'total_due')::bigint, 0),
      rounding_diff = coalesce((p->'result'->>'rounding_diff')::bigint, 0),
      explanation = coalesce(array(select jsonb_array_elements_text(p->'result'->'explanation')), '{}'),
      court_owner_id = v_owner,
      closed_by = p_actor,
      closed_at = now()
    where id = v_id;
    insert into audit_log (entity, entity_id, action, after, actor)
    values ('session', v_id::text, 'close', session_snapshot(v_id), p_actor);
  end if;

  return v_id;
end;
$$;
