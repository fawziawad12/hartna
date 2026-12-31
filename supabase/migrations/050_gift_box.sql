-- The gift box in the square (FAWZI, 2026-12-31): whoever walks to it takes one random gift: money, a stall, a shop, a car, a house,
-- or a look of their own choice. For everybody, once per person, and only for a while. Switched OFF until there is a setting 'gift_until'.
--   on, for a week:  insert into settings values ('gift_until', (now() + interval '7 days')::text) on conflict (key) do update set value = excluded.value;
--   off:             delete from settings where key = 'gift_until';
-- Takes the place of the setting 'free_looks' of 045, which was never switched on. Safe to run again. Run it before the site update.
begin;

alter table players add column if not exists gift text; -- what they got: money:250, stall, shop, car, house, look
alter table players add column if not exists gift_at timestamptz;

create or replace function hartna_gift_until() returns timestamptz
language sql stable security definer set search_path = public as $$
  select value::timestamptz from settings where key = 'gift_until' and value::timestamptz > now()
$$;

-- What a number from 0 to 1 wins. The same gifts as GIFTS in src/economy.js.
create or replace function hartna_gift(p_roll float8) returns text
language sql immutable as $$
  -- a look 58%, 250 15%, a stall 12%, 500 6%, a shop 5%, a car 2.5%, a house 1.5% (FAWZI, 2026-12-31)
  select case when p_roll < 0.58 then 'look' when p_roll < 0.73 then 'money:250' when p_roll < 0.85 then 'stall'
              when p_roll < 0.91 then 'money:500' when p_roll < 0.96 then 'shop' when p_roll < 0.985 then 'car' else 'house' end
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
  -- the souq by the mall has 66 places for the shops of people in apartments: leave a few to buyers
  if won = 'shop' and (select count(*) from items s where s.type = 'shop'
      and exists (select 1 from items a where a.owner = s.owner and a.type = 'apartment')) >= 60 then
    won := 'money:500';
  end if;
  -- the streets have room for 40 cars (MOST in src/cars.js), and the city for so many more houses
  if (won = 'car' and (select count(*) from items where type = 'car') >= 40)
     or (won = 'house' and (select count(*) from items where type = 'house') >= 60) then
    won := 'money:500';
  end if;
  if won in ('stall', 'shop', 'car', 'house') then
    perform hartna_settle(r.username);            -- what they earned until now is counted at the old income
    insert into items (owner, type, plot_index, gift) values (r.username, won, case when won = 'house' then hartna_free_lot() end, true);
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
