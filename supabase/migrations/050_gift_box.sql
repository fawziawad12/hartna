-- The gift box in the square (FAWZI, 2026-12-31): whoever walks to it takes one random gift: money, a stall, a shop, or a look of
-- their own choice. For everybody, once per person, and only for a while. Switched OFF until there is a setting 'gift_until'.
--   on, for a week:  insert into settings values ('gift_until', (now() + interval '7 days')::text) on conflict (key) do update set value = excluded.value;
--   off:             delete from settings where key = 'gift_until';
-- Takes the place of the setting 'free_looks' of 045, which was never switched on. Safe to run again. Run it before the site update.
begin;

alter table players add column if not exists gift text; -- what they got: money:100, stall, shop, look
alter table players add column if not exists gift_at timestamptz;

create or replace function hartna_gift_until() returns timestamptz
language sql stable security definer set search_path = public as $$
  select value::timestamptz from settings where key = 'gift_until' and value::timestamptz > now()
$$;

-- What a number from 0 to 1 wins. The same gifts as GIFTS in src/economy.js.
create or replace function hartna_gift(p_roll float8) returns text
language sql immutable as $$
  select case when p_roll < 0.30 then 'money:100' when p_roll < 0.50 then 'money:250' when p_roll < 0.55 then 'money:500'
              when p_roll < 0.83 then 'look' when p_roll < 0.97 then 'stall' else 'shop' end
$$;

create or replace function take_gift(p_token text) returns json
language plpgsql security definer set search_path = public as $$
declare r players := hartna_me(p_token); won text;
begin
  perform pg_advisory_xact_lock(42);              -- one at a time, as in buy(): a double tap must not win twice
  select * into r from players where username = r.username;
  if hartna_gift_until() is null then raise exception 'gift is closed'; end if;
  if r.gift is not null then raise exception 'gift is taken'; end if;
  won := hartna_gift(random());
  -- a stall or a shop only once, and only for who has a home: the others get the most money instead
  if won in ('stall', 'shop') and (exists (select 1 from items where owner = r.username and type = won)
     or not exists (select 1 from items where owner = r.username and type in ('home', 'house', 'apartment'))) then
    won := 'money:500';
  end if;
  if won in ('stall', 'shop') then
    perform hartna_settle(r.username);            -- what they earned until now is counted at the old income
    insert into items (owner, type, gift) values (r.username, won, true);
  elsif won like 'money:%' then
    perform hartna_settle(r.username);
    update players set balance = balance + split_part(won, ':', 2)::int where username = r.username;
  end if;
  update players set gift = won, gift_at = now() where username = r.username;
  return my_profile(p_token);
end $$;

-- a look of their own choice waits in the fitting room until they take it, also after the box is closed
create or replace function hartna_free_look(p players) returns boolean
language sql stable security definer set search_path = public as $$
  select p.gift is not distinct from 'look' and p.free_look_at is null
$$;

revoke all on function hartna_gift_until(), hartna_gift(float8), hartna_free_look(players) from public, anon, authenticated;
revoke all on function take_gift(text) from public;
grant execute on function take_gift(text) to anon, authenticated;

-- my_profile says what they got, and get_city until when the box is open: change the live text, and stop if it is not as expected
do $do$
declare
  c record; def text;
begin
  for c in select * from (values
    ('my_profile(text)', '''freeLook'', hartna_free_look(r),', '''freeLook'', hartna_free_look(r), ''gift'', r.gift,'),
    ('get_city()', '''now'', now(),', '''now'', now(), ''giftUntil'', hartna_gift_until(),')
  ) v(fn, old, new) loop
    def := pg_get_functiondef(c.fn::regprocedure);
    if position(c.new in def) > 0 then continue; end if;
    if position(c.old in def) = 0 then raise exception '% is not as expected', c.fn; end if;
    execute replace(def, c.old, c.new);
  end loop;
end $do$;

commit;
notify pgrst, 'reload schema';
