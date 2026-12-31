-- 26 more clothes: Santa and the snow (FAWZI, 2026-12-31).
-- Safe to run again. Run it before the site update.
begin;

-- the same keys, places and prices as CLOTHES in src/economy.js
create or replace function hartna_cloth(p_ref text, out place text, out price int)
language sql immutable set search_path = public as $$
  select c.place, c.price from (values
    ('santa', 'body', 250), ('santadress', 'body', 250), ('snowqueen', 'body', 250), ('farwa', 'body', 250), ('elf', 'body', 250),
    ('parka', 'body', 250), ('skisuit', 'body', 250), ('nordic', 'body', 250), ('graduate', 'body', 250), ('varsity', 'body', 250),
    ('tracksuit', 'body', 250), ('puffer', 'body', 250), ('camelcoat', 'body', 250), ('denimjacket', 'body', 250), ('doctor', 'body', 250),
    ('pilot', 'body', 250), ('chef', 'body', 250), ('astronaut', 'body', 250), ('tuxedo', 'body', 250), ('vest', 'body', 250),
    ('greythobe', 'body', 250), ('qumbaz', 'body', 250), ('linen', 'body', 250), ('polo', 'body', 250), ('summer', 'body', 250),
    ('princess', 'body', 250), ('kaftan', 'body', 250), ('ruby', 'body', 250), ('openabaya', 'body', 250), ('blazer', 'body', 250),
    ('schoolskirt', 'body', 250), ('overall', 'body', 250), ('sunny', 'body', 250), ('lilac', 'body', 250), ('gown', 'body', 250),
    ('rosedress', 'body', 250), ('blushdress', 'body', 250), ('jilbab', 'body', 250), ('pinstripe', 'body', 250), ('cableknit', 'body', 250),
    ('thobe', 'body', 250), ('furcoat', 'body', 250), ('hoodie', 'body', 250), ('football', 'body', 250), ('abaya', 'body', 250),
    ('leather', 'body', 250), ('tatreez', 'body', 250), ('suit', 'body', 250), ('gold', 'body', 250), ('straight', 'hair', 0),
    ('longcurls', 'hair', 0), ('braids', 'hair', 0), ('sidebraid', 'hair', 0), ('hightail', 'hair', 0), ('twobuns', 'hair', 0),
    ('shortbangs', 'hair', 0), ('fade', 'hair', 0), ('quiff', 'hair', 0), ('buzz', 'hair', 0), ('spikes', 'hair', 0),
    ('manlong', 'hair', 0), ('manbun', 'hair', 0), ('afro', 'hair', 0), ('waves', 'hair', 0), ('halfup', 'hair', 0),
    ('ponytail', 'hair', 0), ('bun', 'hair', 0), ('bob', 'hair', 0), ('parted', 'hair', 0), ('tousled', 'hair', 0),
    ('curls', 'hair', 0), ('combed', 'hair', 0), ('santahat', 'head', 50), ('snowhijab', 'head', 100), ('elfhat', 'head', 50),
    ('antlers', 'head', 50), ('snowhat', 'head', 50), ('ushanka', 'head', 50), ('earmuffs', 'head', 50), ('satinhijab', 'head', 100),
    ('turbanhijab', 'head', 100), ('flowercrown', 'head', 50), ('beret', 'head', 50), ('strawhat', 'head', 50), ('turban', 'head', 100),
    ('fedora', 'head', 50), ('gradcap', 'head', 50), ('buckethat', 'head', 50), ('backcap', 'head', 50), ('headphones', 'head', 50),
    ('pilotcap', 'head', 50), ('chefhat', 'head', 50), ('tiara', 'head', 50), ('shawl', 'head', 100), ('blushhijab', 'head', 100),
    ('khimar', 'head', 100), ('niqab', 'head', 100), ('hijab', 'head', 50), ('shemagh', 'head', 50), ('ghutra', 'head', 50),
    ('beanie', 'head', 50), ('cap', 'head', 50), ('tarboush', 'head', 50), ('crown', 'head', 50), ('santaboots', 'feet', 100),
    ('snowboots', 'feet', 100), ('iceskates', 'feet', 100), ('hightops', 'feet', 100), ('runners', 'feet', 100), ('chelsea', 'feet', 100),
    ('platforms', 'feet', 100), ('goldheels', 'feet', 100), ('flats', 'feet', 50), ('heels', 'feet', 50), ('loafers', 'feet', 100),
    ('sandals', 'feet', 50), ('sneakers', 'feet', 100), ('boots', 'feet', 100), ('whiteboots', 'feet', 100), ('giftbox', 'hand', 50),
    ('candycane', 'hand', 50), ('mittens', 'hand', 50), ('book', 'hand', 50), ('coffee', 'hand', 50), ('ball', 'hand', 50),
    ('briefcase', 'hand', 50), ('goldwatch', 'hand', 100), ('bouquet', 'hand', 50), ('tote', 'hand', 50), ('goldclutch', 'hand', 50),
    ('handbag', 'hand', 50), ('misbaha', 'hand', 50), ('watch', 'hand', 50), ('santasack', 'back', 100), ('skis', 'back', 100),
    ('schoolbag', 'back', 50), ('wings', 'back', 100), ('cape', 'back', 100), ('guitar', 'back', 50), ('bisht', 'back', 100),
    ('balloons', 'back', 50), ('backpack', 'back', 50), ('oud', 'back', 50), ('santabeard', 'face', 50), ('skigoggles', 'face', 50),
    ('glasses', 'face', 50), ('aviators', 'face', 50), ('hearts', 'face', 50), ('sunglasses', 'face', 50), ('candyscarf', 'neck', 50),
    ('medal', 'neck', 50), ('camera', 'neck', 50), ('woolscarf', 'neck', 50), ('pearls', 'neck', 50), ('kufiya', 'neck', 50),
    ('chain', 'neck', 50)
  ) c(key, place, price) where c.key = p_ref
$$;

commit;
notify pgrst, 'reload schema';
