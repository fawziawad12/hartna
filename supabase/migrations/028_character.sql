-- مدينتنا: كل ساكن بيختار شخصيته، ولد أو بنت.
-- Everybody starts as a boy, as they all looked until now. A girl has long hair and wears pink for free (src/clothes.js);
-- bought clothes go on top the same way for both. Run it before the site update. Safe to run again.
begin;

alter table players add column if not exists character text not null default 'boy' check (character in ('boy', 'girl'));

-- same as 026, with the character
create or replace function my_profile(p_token text) returns json
language plpgsql stable security definer set search_path = public as $$
declare r players := hartna_me(p_token);
begin
  return json_build_object('username', r.username, 'name', r.display_name, 'age', r.age, 'outfit', r.outfit, 'character', r.character,
    'number', r.number, 'balance', round(hartna_balance(r), 2), 'income', hartna_income(r.username), 'workUntil', r.work_until,
    'hasPassword', r.pw_hash is not null,
    'email', (select e.email from player_emails e where e.username = r.username),
    'assets', coalesce((select json_agg(json_build_object('id', i.id, 'type', i.type, 'ref', i.ref,
               'plotIndex', i.plot_index, 'forSale', i.for_sale, 'forSaleTo', i.for_sale_to) order by i.id)
               from items i where i.owner = r.username), '[]'::json));
end $$;

-- same as 026, with the character
create or replace function get_city() returns json
language sql stable security definer set search_path = public as $$
  select json_build_object(
    'followers', coalesce((select value::int from settings where key = 'followers'), (select count(*) from players)),
    'instagram', (select value from settings where key = 'instagram'),
    'now', now(),
    'mall', json_build_object('apartmentPrice', coalesce(hartna_price('apartment'), 0), 'top', coalesce((select json_agg(json_build_object('username', username, 'wealth', wealth) order by rank)
              from weekly_top where closed_at = (select max(closed_at) from weekly_top)), '[]'::json)),
    'residents', coalesce((select json_agg(json_build_object(
        'username', p.username, 'name', p.display_name, 'number', p.number,
        'outfit', p.outfit, 'character', p.character, 'joinedAt', p.joined_at, 'verified', p.verified,
        'balance', round(hartna_balance(p), 2), 'balanceAt', now(), 'income', hartna_income(p.username), 'workUntil', p.work_until,
        'assets', coalesce((select json_agg(json_build_object('id', i.id, 'type', i.type, 'ref', i.ref,
                   'plotIndex', i.plot_index, 'forSale', i.for_sale, 'forSaleTo', i.for_sale_to) order by i.id)
                   from items i where i.owner = p.username), '[]'::json)
      ) order by p.number) from players p), '[]'::json)
  )
$$;

create or replace function set_character(p_token text, p_character text) returns json
language plpgsql security definer set search_path = public as $$
declare r players := hartna_me(p_token);
begin
  if p_character is null or p_character not in ('boy', 'girl') then raise exception 'unknown item'; end if;
  update players set character = p_character where username = r.username;
  return my_profile(p_token);
end $$;

revoke all on function set_character(text, text) from public;
grant execute on function set_character(text, text) to anon, authenticated;

commit;
notify pgrst, 'reload schema';
