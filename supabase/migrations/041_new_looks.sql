-- New clothes, all at about the price of the white outfit, free hair designs, hair colors and faces (FAWZI, 2026-12-28).
-- Nobody has bought anything at the old prices. Safe to run again. Run it before the site update.

-- the same keys, places and prices as CLOTHES in src/economy.js
create or replace function hartna_cloth(p_ref text, out place text, out price int)
language sql immutable set search_path = public as $$
  select c.place, c.price from (values
    ('gown', 'body', 250), ('rosedress', 'body', 250), ('blushdress', 'body', 250), ('jilbab', 'body', 250), ('pinstripe', 'body', 250),
    ('cableknit', 'body', 250), ('thobe', 'body', 250), ('furcoat', 'body', 250), ('hoodie', 'body', 250), ('football', 'body', 250),
    ('abaya', 'body', 250), ('leather', 'body', 250), ('tatreez', 'body', 250), ('suit', 'body', 250), ('gold', 'body', 250),
    ('waves', 'hair', 0), ('halfup', 'hair', 0), ('ponytail', 'hair', 0), ('bun', 'hair', 0), ('bob', 'hair', 0),
    ('parted', 'hair', 0), ('tousled', 'hair', 0), ('curls', 'hair', 0), ('combed', 'hair', 0), ('tiara', 'head', 50),
    ('shawl', 'head', 100), ('blushhijab', 'head', 100), ('khimar', 'head', 100), ('niqab', 'head', 100), ('hijab', 'head', 50),
    ('shemagh', 'head', 50), ('ghutra', 'head', 50), ('beanie', 'head', 50), ('cap', 'head', 50), ('tarboush', 'head', 50),
    ('crown', 'head', 50), ('heels', 'feet', 50), ('loafers', 'feet', 100), ('sandals', 'feet', 50), ('sneakers', 'feet', 100),
    ('boots', 'feet', 100), ('whiteboots', 'feet', 100), ('goldclutch', 'hand', 50), ('handbag', 'hand', 50), ('misbaha', 'hand', 50),
    ('watch', 'hand', 50), ('bisht', 'back', 100), ('balloons', 'back', 50), ('backpack', 'back', 50), ('oud', 'back', 50),
    ('sunglasses', 'face', 50), ('kufiya', 'neck', 50), ('chain', 'neck', 50)
  ) c(key, place, price) where c.key = p_ref
$$;

-- null: what everybody has before they choose. The keys are also FACES in src/faces.js and HAIR_COLORS in src/hair.js.
alter table players add column if not exists face text check (face in ('soft', 'bright', 'calm', 'sweet', 'green', 'classic', 'friendly', 'stubble', 'beard', 'strong'));
alter table players add column if not exists hair_color text check (hair_color in ('black', 'darkbrown', 'brown', 'chestnut', 'honey', 'blonde'));

-- Small changes to functions that later migrations have rewritten: change the live text, and stop if it is not as expected.
do $do$
declare f regprocedure; def text; old text; new text;
begin
  for f, old, new in values
    ('dress(text,text,int)'::regprocedure, 'cardinality(look) > 7', 'cardinality(look) > 8'), -- the hand is a place now
    ('my_profile(text)', '''skin'', r.skin,', '''skin'', r.skin, ''face'', r.face, ''hairColor'', r.hair_color,'),
    ('get_city()', '''skin'', p.skin,', '''skin'', p.skin, ''face'', p.face, ''hairColor'', p.hair_color,')
  loop
    def := pg_get_functiondef(f);
    if position(new in def) > 0 then continue; end if;
    if position(old in def) = 0 then raise exception '% is not as expected', f; end if;
    execute replace(def, old, new);
  end loop;
end $do$;

-- the face or the color of the hair; what is left out stays as it is
create or replace function set_look(p_token text, p_face text default null, p_hair text default null) returns json
language plpgsql security definer set search_path = public as $$
declare r players := hartna_me(p_token);
begin
  update players set face = coalesce(p_face, face), hair_color = coalesce(p_hair, hair_color) where username = r.username;
  return my_profile(p_token);
exception when check_violation then raise exception 'unknown item';
end $$;
revoke all on function set_look(text, text, text) from public;
grant execute on function set_look(text, text, text) to anon, authenticated;

notify pgrst, 'reload schema';
