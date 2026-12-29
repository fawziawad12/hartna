-- 77 more clothes and hair designs, five more hair colors, and a gift that is switched off: one whole look for free (FAWZI, 2026-12-29).
-- Safe to run again. Run it before the site update.
begin;

-- the same keys, places and prices as CLOTHES in src/economy.js
create or replace function hartna_cloth(p_ref text, out place text, out price int)
language sql immutable set search_path = public as $$
  select c.place, c.price from (values
    ('graduate', 'body', 250), ('varsity', 'body', 250), ('tracksuit', 'body', 250), ('puffer', 'body', 250), ('camelcoat', 'body', 250),
    ('denimjacket', 'body', 250), ('doctor', 'body', 250), ('pilot', 'body', 250), ('chef', 'body', 250), ('astronaut', 'body', 250),
    ('tuxedo', 'body', 250), ('vest', 'body', 250), ('greythobe', 'body', 250), ('qumbaz', 'body', 250), ('linen', 'body', 250),
    ('polo', 'body', 250), ('summer', 'body', 250), ('princess', 'body', 250), ('kaftan', 'body', 250), ('ruby', 'body', 250),
    ('openabaya', 'body', 250), ('blazer', 'body', 250), ('schoolskirt', 'body', 250), ('overall', 'body', 250), ('sunny', 'body', 250),
    ('lilac', 'body', 250), ('gown', 'body', 250), ('rosedress', 'body', 250), ('blushdress', 'body', 250), ('jilbab', 'body', 250),
    ('pinstripe', 'body', 250), ('cableknit', 'body', 250), ('thobe', 'body', 250), ('furcoat', 'body', 250), ('hoodie', 'body', 250),
    ('football', 'body', 250), ('abaya', 'body', 250), ('leather', 'body', 250), ('tatreez', 'body', 250), ('suit', 'body', 250),
    ('gold', 'body', 250), ('straight', 'hair', 0), ('longcurls', 'hair', 0), ('braids', 'hair', 0), ('sidebraid', 'hair', 0),
    ('hightail', 'hair', 0), ('twobuns', 'hair', 0), ('shortbangs', 'hair', 0), ('fade', 'hair', 0), ('quiff', 'hair', 0),
    ('buzz', 'hair', 0), ('spikes', 'hair', 0), ('manlong', 'hair', 0), ('manbun', 'hair', 0), ('afro', 'hair', 0),
    ('waves', 'hair', 0), ('halfup', 'hair', 0), ('ponytail', 'hair', 0), ('bun', 'hair', 0), ('bob', 'hair', 0),
    ('parted', 'hair', 0), ('tousled', 'hair', 0), ('curls', 'hair', 0), ('combed', 'hair', 0), ('satinhijab', 'head', 100),
    ('turbanhijab', 'head', 100), ('flowercrown', 'head', 50), ('beret', 'head', 50), ('strawhat', 'head', 50), ('turban', 'head', 100),
    ('fedora', 'head', 50), ('gradcap', 'head', 50), ('buckethat', 'head', 50), ('backcap', 'head', 50), ('headphones', 'head', 50),
    ('pilotcap', 'head', 50), ('chefhat', 'head', 50), ('tiara', 'head', 50), ('shawl', 'head', 100), ('blushhijab', 'head', 100),
    ('khimar', 'head', 100), ('niqab', 'head', 100), ('hijab', 'head', 50), ('shemagh', 'head', 50), ('ghutra', 'head', 50),
    ('beanie', 'head', 50), ('cap', 'head', 50), ('tarboush', 'head', 50), ('crown', 'head', 50), ('hightops', 'feet', 100),
    ('runners', 'feet', 100), ('chelsea', 'feet', 100), ('platforms', 'feet', 100), ('goldheels', 'feet', 100), ('flats', 'feet', 50),
    ('heels', 'feet', 50), ('loafers', 'feet', 100), ('sandals', 'feet', 50), ('sneakers', 'feet', 100), ('boots', 'feet', 100),
    ('whiteboots', 'feet', 100), ('book', 'hand', 50), ('coffee', 'hand', 50), ('ball', 'hand', 50), ('briefcase', 'hand', 50),
    ('goldwatch', 'hand', 100), ('bouquet', 'hand', 50), ('tote', 'hand', 50), ('goldclutch', 'hand', 50), ('handbag', 'hand', 50),
    ('misbaha', 'hand', 50), ('watch', 'hand', 50), ('schoolbag', 'back', 50), ('wings', 'back', 100), ('cape', 'back', 100),
    ('guitar', 'back', 50), ('bisht', 'back', 100), ('balloons', 'back', 50), ('backpack', 'back', 50), ('oud', 'back', 50),
    ('glasses', 'face', 50), ('aviators', 'face', 50), ('hearts', 'face', 50), ('sunglasses', 'face', 50), ('medal', 'neck', 50),
    ('camera', 'neck', 50), ('woolscarf', 'neck', 50), ('pearls', 'neck', 50), ('kufiya', 'neck', 50), ('chain', 'neck', 50)
  ) c(key, place, price) where c.key = p_ref
$$;

-- the keys of HAIR_COLORS in src/hair.js
alter table players drop constraint if exists players_hair_color_check;
alter table players add constraint players_hair_color_check check (hair_color in ('black', 'darkbrown', 'brown', 'chestnut', 'honey', 'blonde', 'ginger', 'burgundy', 'silver', 'pink', 'blue'));

-- ---- The gift ----------------------------------------------------------------------------------------------
-- Off until there is a setting 'free_looks': how many people get it, the first who take it. Everybody can take it once.
--   on:  insert into settings values ('free_looks', '1000') on conflict (key) do update set value = excluded.value;
--   off: delete from settings where key = 'free_looks';
alter table players add column if not exists free_look_at timestamptz;

create or replace function hartna_free_look(p players) returns boolean
language sql stable security definer set search_path = public as $$
  select p.free_look_at is null
     and coalesce((select value::int from settings where key = 'free_looks'), 0) > (select count(*) from players where free_look_at is not null)
$$;
revoke all on function hartna_free_look(players) from public, anon, authenticated;

-- the whole look they have on in the fitting room becomes theirs; gifts don't count as wealth
create or replace function take_free_look(p_token text, p_outfit text) returns json
language plpgsql security definer set search_path = public as $$
declare r players := hartna_me(p_token); look text[] := string_to_array(coalesce(p_outfit, ''), ',');
begin
  if cardinality(look) = 0 or cardinality(look) > 8
     or exists (select 1 from unnest(look) k where (hartna_cloth(k)).price is null)
     or (select count(distinct (hartna_cloth(k)).place) from unnest(look) k) <> cardinality(look) then
    raise exception 'unknown item';
  end if;
  perform pg_advisory_xact_lock(42);              -- one at a time, as in dress()
  select * into r from players where username = r.username;
  if not hartna_free_look(r) then raise exception 'gift is over'; end if;
  insert into items (owner, type, ref, gift)
    select r.username, 'outfit', k, true from unnest(look) k
     where (hartna_cloth(k)).price > 0
       and not exists (select 1 from items i where i.owner = r.username and i.type = 'outfit' and i.ref = k);
  if not found then raise exception 'unknown item'; end if; -- nothing new in it: the gift stays
  update players set outfit = array_to_string(look, ','), free_look_at = now() where username = r.username;
  return my_profile(p_token);
end $$;
revoke all on function take_free_look(text, text) from public;
grant execute on function take_free_look(text, text) to anon, authenticated;

-- my_profile tells the site whether the gift is waiting: change the live text, and stop if it is not as expected
do $do$
declare
  def text := pg_get_functiondef('my_profile(text)'::regprocedure);
  old text := '''hairColor'', r.hair_color,';
  new text := '''hairColor'', r.hair_color, ''freeLook'', hartna_free_look(r),';
begin
  if position(new in def) > 0 then return; end if;
  if position(old in def) = 0 then raise exception 'my_profile is not as expected'; end if;
  execute replace(def, old, new);
end $do$;

commit;
notify pgrst, 'reload schema';
