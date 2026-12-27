-- The white outfit costs 400 instead of 1,000 (FAWZI, 2026-12-27). Safe to run again. Run it before the site update.

-- the same keys, places and prices as CLOTHES in src/economy.js
create or replace function hartna_cloth(p_ref text, out place text, out price int)
language sql immutable set search_path = public as $$
  select c.place, c.price from (values
    ('hoodie', 'body', 300), ('football', 'body', 350), ('thobe', 'body', 400), ('abaya', 'body', 400),
    ('leather', 'body', 900), ('tatreez', 'body', 1200), ('suit', 'body', 1500), ('gold', 'body', 20000),
    ('furcoat', 'body', 250), ('waves', 'hair', 0), ('whiteboots', 'feet', 100), ('handbag', 'back', 50),
    ('beanie', 'head', 80), ('cap', 'head', 100), ('hijab', 'head', 100), ('tarboush', 'head', 200),
    ('shemagh', 'head', 250), ('crown', 'head', 15000),
    ('sandals', 'feet', 60), ('sneakers', 'feet', 180), ('boots', 'feet', 300),
    ('sunglasses', 'face', 150), ('kufiya', 'neck', 200), ('chain', 'neck', 2500),
    ('balloons', 'back', 120), ('backpack', 'back', 250), ('oud', 'back', 800), ('bisht', 'back', 3000)
  ) c(key, place, price) where c.key = p_ref
$$;
