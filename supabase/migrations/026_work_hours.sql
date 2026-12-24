-- مدينتنا: اللاعب بيشتغل أكثر لما صاحبه يفوت.
-- Money no longer grows around the clock. A character works:
--   1) a daily shift, 8:00 to 16:00 in Jordan (UTC+3 all year), for everybody, with no visit needed;
--   2) overtime: every visit of its owner gives 4 more hours from that moment. Hours that fall inside the
--      shift don't count against them, and visiting again starts the 4 hours over (they don't pile up).
-- The phone pays 4 an hour (was 6 around the clock) and food is 16 a day (was 48), taken out of the shift only (2 an hour):
-- a day without a visit still ends 16 up, and money never goes down while nobody plays.
-- An hour of work brings 3 more with a stall, 8 with a shop, 15 with a mall shop, 6 with an extra house. Prices stay as they were.
-- With a stall that is 40 a day without a visit and 124 with 3 visits (FAWZI: about 40 and 120).
-- Days from zero to the stall / shop / mall shop: 32 / 107 / 203 without visits, 8 / 33 / 68 with 3 visits a day,
-- 5 / 22 / 49 working around the clock with 5 paid comments a day.
-- Keep in sync with src/economy.js (SHIFT_HOURS, OVERTIME_HOURS, FOOD_PER_DAY).
begin;

-- everything earned until now is counted under the old rule first
select count(hartna_settle(username)) from players;

alter table players add column if not exists work_until timestamptz;

-- income of one hour of work; food is no longer taken out here (it is in hartna_balance)
create or replace function hartna_income(p_username text) returns numeric
language sql stable security definer set search_path = public as $$
  select 4
    + 6 * greatest(count(*) filter (where type in ('home', 'house')) - 1, 0)
    + coalesce(sum(case type when 'stall' then 3 when 'shop' then 8 when 'mallshop' then 15
        when 'building' then 120 when 'tower' then 600 else 0 end), 0)
  from items where owner = p_username
$$;

-- hours of daily shift from the epoch until p_at; two of these subtracted are the shift hours between them
create or replace function hartna_shift_hours(p_at timestamptz) returns numeric
language sql immutable as $$
  select floor(h / 24) * 8 + least(h - floor(h / 24) * 24, 8) from (select extract(epoch from p_at) / 3600 - 5 as h) x
$$;

-- when the overtime of a visit at p_at ends: 4 hours outside the shift
create or replace function hartna_overtime_end(p_at timestamptz) returns timestamptz
language sql immutable as $$
  select p_at + make_interval(secs => 3600 * (4 + case when h < 8 then 8 - h when h > 20 then 8 else 0 end)::float8)
    from (select x - floor(x / 24) * 24 as h from (select extract(epoch from p_at) / 3600 - 5 as x) y) z
$$;

create or replace function hartna_balance(p players) returns numeric
language sql stable set search_path = public as $$
  select p.balance + hartna_income(p.username) * (shift + overtime) - 2 * shift
    from (select hartna_shift_hours(now()) - hartna_shift_hours(p.balance_at) as shift,
                 extract(epoch from (o - p.balance_at)) / 3600 - (hartna_shift_hours(o) - hartna_shift_hours(p.balance_at)) as overtime
            from (select greatest(p.balance_at, least(now(), coalesce(p.work_until, p.balance_at))) as o) a) b
$$;

-- the owner is in the city: their character goes out to work
create or replace function visit(p_token text) returns json
language plpgsql security definer set search_path = public as $$
declare r players := hartna_me(p_token);
begin
  perform hartna_settle(r.username);
  update players set work_until = hartna_overtime_end(now()) where username = r.username;
  return my_profile(p_token);
end $$;

-- same as 020, with workUntil
create or replace function my_profile(p_token text) returns json
language plpgsql stable security definer set search_path = public as $$
declare r players := hartna_me(p_token);
begin
  return json_build_object('username', r.username, 'name', r.display_name, 'age', r.age, 'outfit', r.outfit,
    'number', r.number, 'balance', round(hartna_balance(r), 2), 'income', hartna_income(r.username), 'workUntil', r.work_until,
    'hasPassword', r.pw_hash is not null,
    'email', (select e.email from player_emails e where e.username = r.username),
    'assets', coalesce((select json_agg(json_build_object('id', i.id, 'type', i.type, 'ref', i.ref,
               'plotIndex', i.plot_index, 'forSale', i.for_sale, 'forSaleTo', i.for_sale_to) order by i.id)
               from items i where i.owner = r.username), '[]'::json));
end $$;

-- same as 022, with workUntil, and with the balance as it is now (pages still open on the old rule stay nearly right)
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
        'outfit', p.outfit, 'joinedAt', p.joined_at, 'verified', p.verified,
        'balance', round(hartna_balance(p), 2), 'balanceAt', now(), 'income', hartna_income(p.username), 'workUntil', p.work_until,
        'assets', coalesce((select json_agg(json_build_object('id', i.id, 'type', i.type, 'ref', i.ref,
                   'plotIndex', i.plot_index, 'forSale', i.for_sale, 'forSaleTo', i.for_sale_to) order by i.id)
                   from items i where i.owner = p.username), '[]'::json)
      ) order by p.number) from players p), '[]'::json)
  )
$$;

revoke all on function hartna_income(text), hartna_balance(players), hartna_shift_hours(timestamptz), hartna_overtime_end(timestamptz) from public, anon, authenticated;
revoke all on function visit(text) from public;
grant execute on function visit(text) to anon, authenticated;

commit;
notify pgrst, 'reload schema';
