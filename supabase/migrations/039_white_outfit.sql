-- The white outfit: fur jacket with skirt, long wavy hair, white boots and a handbag (FAWZI, 2026-12-27).
-- Hair is a new place on the body, free for all. Everybody can also choose the color of their skin, free. Safe to run again. Run it before the site update.
begin;

-- the same keys, places and prices as CLOTHES in src/economy.js
create or replace function hartna_cloth(p_ref text, out place text, out price int)
language sql immutable set search_path = public as $$
  select c.place, c.price from (values
    ('hoodie', 'body', 300), ('football', 'body', 350), ('thobe', 'body', 400), ('abaya', 'body', 400),
    ('leather', 'body', 900), ('tatreez', 'body', 1200), ('suit', 'body', 1500), ('gold', 'body', 20000),
    ('furcoat', 'body', 600), ('waves', 'hair', 0), ('whiteboots', 'feet', 250), ('handbag', 'back', 150),
    ('beanie', 'head', 80), ('cap', 'head', 100), ('hijab', 'head', 100), ('tarboush', 'head', 200),
    ('shemagh', 'head', 250), ('crown', 'head', 15000),
    ('sandals', 'feet', 60), ('sneakers', 'feet', 180), ('boots', 'feet', 300),
    ('sunglasses', 'face', 150), ('kufiya', 'neck', 200), ('chain', 'neck', 2500),
    ('balloons', 'back', 120), ('backpack', 'back', 250), ('oud', 'back', 800), ('bisht', 'back', 3000)
  ) c(key, place, price) where c.key = p_ref
$$;

-- null: the color the site gives them (skinOf in src/clothes.js)
alter table players add column if not exists skin text check (skin in ('white', 'fair', 'wheat', 'tan', 'brown', 'dark'));

-- a gift is owned like anything else, but does not count as wealth on the leaderboard
alter table items add column if not exists gift boolean not null default false;

create or replace function hartna_wealth(p players) returns bigint
language sql stable security definer set search_path = public as $$
  select floor(hartna_balance(p) + coalesce((select sum(coalesce(hartna_price(i.type, i.ref), 0)) from items i where i.owner = p.username and not i.gift), 0))::bigint
$$;

-- Small changes to functions that later migrations have rewritten: change the live text, and stop if it is not as expected.
do $do$
declare f regprocedure; def text; old text; new text;
begin
  for f, old, new in values
    ('dress(text,text,int)'::regprocedure, 'cardinality(look) > 6', 'cardinality(look) > 7'), -- seven places now
    ('my_profile(text)', '''forSaleTo'', i.for_sale_to)', '''forSaleTo'', i.for_sale_to, ''gift'', i.gift)'), -- the site counts wealth too
    ('get_city()', '''forSaleTo'', i.for_sale_to)', '''forSaleTo'', i.for_sale_to, ''gift'', i.gift)'),
    ('my_profile(text)', '''character'', r.character,', '''character'', r.character, ''skin'', r.skin,'),
    ('get_city()', '''character'', p.character,', '''character'', p.character, ''skin'', p.skin,')
  loop
    def := pg_get_functiondef(f);
    if position(new in def) > 0 then continue; end if;
    if position(old in def) = 0 then raise exception '% is not as expected', f; end if;
    execute replace(def, old, new);
  end loop;
end $do$;

create or replace function set_skin(p_token text, p_skin text) returns json
language plpgsql security definer set search_path = public as $$
declare r players := hartna_me(p_token);
begin
  if p_skin is null or p_skin not in ('white', 'fair', 'wheat', 'tan', 'brown', 'dark') then raise exception 'unknown item'; end if;
  update players set skin = p_skin where username = r.username;
  return my_profile(p_token);
end $$;
revoke all on function set_skin(text, text) from public;
grant execute on function set_skin(text, text) to anon, authenticated;

-- The one who designed it gets it for free, and wears it.
insert into items (owner, type, ref, gift)
select p.username, 'outfit', k, true
  from players p, unnest(array['furcoat', 'whiteboots', 'handbag']) k
 where p.username = '1ioilk'
   and not exists (select 1 from items i where i.owner = p.username and i.type = 'outfit' and i.ref = k);
update players set outfit = 'furcoat,waves,whiteboots,handbag', character = 'girl', skin = 'white'
 where username = '1ioilk' and outfit = 'hartna';

commit;
notify pgrst, 'reload schema';
