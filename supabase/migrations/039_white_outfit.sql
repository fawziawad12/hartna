-- The white outfit: fur jacket with skirt, long wavy hair, white boots and a handbag (FAWZI, 2026-12-27).
-- Hair is a new place on the body, so it goes together with a hat. Safe to run again. Run it before the site update.

-- the same keys, places and prices as CLOTHES in src/economy.js
create or replace function hartna_cloth(p_ref text, out place text, out price int)
language sql immutable set search_path = public as $$
  select c.place, c.price from (values
    ('hoodie', 'body', 300), ('football', 'body', 350), ('thobe', 'body', 400), ('abaya', 'body', 400),
    ('leather', 'body', 900), ('tatreez', 'body', 1200), ('suit', 'body', 1500), ('gold', 'body', 20000),
    ('furcoat', 'body', 600), ('waves', 'hair', 200), ('whiteboots', 'feet', 250), ('handbag', 'back', 150),
    ('beanie', 'head', 80), ('cap', 'head', 100), ('hijab', 'head', 100), ('tarboush', 'head', 200),
    ('shemagh', 'head', 250), ('crown', 'head', 15000),
    ('sandals', 'feet', 60), ('sneakers', 'feet', 180), ('boots', 'feet', 300),
    ('sunglasses', 'face', 150), ('kufiya', 'neck', 200), ('chain', 'neck', 2500),
    ('balloons', 'back', 120), ('backpack', 'back', 250), ('oud', 'back', 800), ('bisht', 'back', 3000)
  ) c(key, place, price) where c.key = p_ref
$$;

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
  foreach f in array array['dress(text,text,int)', 'my_profile(text)', 'get_city()']::regprocedure[] loop
    def := pg_get_functiondef(f);
    if f = 'dress(text,text,int)'::regprocedure then
      old := 'cardinality(look) > 6';                 -- seven places now
      new := 'cardinality(look) > 7';
    else
      old := '''forSaleTo'', i.for_sale_to)';      -- the site counts wealth too
      new := '''forSaleTo'', i.for_sale_to, ''gift'', i.gift)';
    end if;
    if position(new in def) > 0 then continue; end if;
    if position(old in def) = 0 then raise exception '% is not as expected', f; end if;
    execute replace(def, old, new);
  end loop;
end $do$;

-- The one who designed it gets it for free, and wears it.
insert into items (owner, type, ref, gift)
select p.username, 'outfit', k, true
  from players p, unnest(array['furcoat', 'waves', 'whiteboots', 'handbag']) k
 where p.username = '1ioilk'
   and not exists (select 1 from items i where i.owner = p.username and i.type = 'outfit' and i.ref = k);
update players set outfit = 'furcoat,waves,whiteboots,handbag', character = 'girl'
 where username = '1ioilk' and outfit = 'hartna';
