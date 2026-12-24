-- 3D clothes: pieces that are bought once and mixed, one for each place on the body (FAWZI, 2026-12-24).
-- Safe to run again. Run it before the site update. Nobody owned any of the old outfits when it was written.

-- the same keys, places and prices as CLOTHES in src/economy.js
create or replace function hartna_cloth(p_ref text, out place text, out price int)
language sql immutable set search_path = public as $$
  select c.place, c.price from (values
    ('hoodie', 'body', 300), ('football', 'body', 350), ('thobe', 'body', 400), ('abaya', 'body', 400),
    ('leather', 'body', 900), ('tatreez', 'body', 1200), ('suit', 'body', 1500), ('gold', 'body', 20000),
    ('beanie', 'head', 80), ('cap', 'head', 100), ('hijab', 'head', 100), ('tarboush', 'head', 200),
    ('shemagh', 'head', 250), ('crown', 'head', 15000),
    ('sandals', 'feet', 60), ('sneakers', 'feet', 180), ('boots', 'feet', 300),
    ('sunglasses', 'face', 150), ('kufiya', 'neck', 200), ('chain', 'neck', 2500),
    ('balloons', 'back', 120), ('backpack', 'back', 250), ('oud', 'back', 800), ('bisht', 'back', 3000)
  ) c(key, place, price) where c.key = p_ref
$$;

-- as in 011, with the clothes from the list above
create or replace function hartna_price(p_type text, p_ref text default null) returns int
language sql stable security definer set search_path = public as $$
  select case p_type
    when 'stall' then 500 when 'shop' then 3000 when 'floor' then 8000 when 'house' then 12000
    when 'mallshop' then 10000
    when 'apartment' then nullif((select value::int from settings where key = 'apartment_price'), 0)
    when 'outfit' then (hartna_cloth(p_ref)).price
    else null end
$$;

-- Put on "cap,hoodie" ('hartna' = the city's own clothes) and buy what is missing, all or nothing.
-- p_pay is the price the person saw: never take more than that.
create or replace function dress(p_token text, p_outfit text, p_pay int default 0) returns json
language plpgsql security definer set search_path = public as $$
declare r players := hartna_me(p_token); look text[]; missing text[]; cost int; b numeric;
begin
  look := case when coalesce(p_outfit, '') in ('', 'hartna') then '{}'::text[] else string_to_array(p_outfit, ',') end;
  if cardinality(look) > 6
     or exists (select 1 from unnest(look) k where (hartna_cloth(k)).price is null)
     or (select count(distinct (hartna_cloth(k)).place) from unnest(look) k) <> cardinality(look) then
    raise exception 'unknown item';
  end if;
  perform pg_advisory_xact_lock(42);              -- one purchase at a time, as in buy()
  select coalesce(array_agg(k), '{}'), coalesce(sum((hartna_cloth(k)).price), 0) into missing, cost
    from unnest(look) k
   where not exists (select 1 from items i where i.owner = r.username and i.type = 'outfit' and i.ref = k);
  if cost > 0 then
    if coalesce(p_pay, 0) = 0 then raise exception 'buy it first'; end if;
    if cost > p_pay then raise exception 'price changed'; end if;
    b := hartna_settle(r.username);
    if b < cost then raise exception 'not enough money'; end if;
    update players set balance = balance - cost where username = r.username;
    insert into items (owner, type, ref) select r.username, 'outfit', k from unnest(missing) k;
  end if;
  update players set outfit = coalesce(nullif(array_to_string(look, ','), ''), 'hartna') where username = r.username;
  return my_profile(p_token);
end $$;

-- pages that are still open with the old site call this one
create or replace function wear(p_token text, p_outfit text) returns json
language sql security definer set search_path = public as $$ select dress(p_token, p_outfit, 0) $$;

revoke all on function hartna_cloth(text), hartna_price(text, text) from public, anon, authenticated;
revoke all on function dress(text, text, int), wear(text, text) from public;
grant execute on function dress(text, text, int), wear(text, text) to anon, authenticated;
