-- Furniture for one's own home, bought piece by piece (FAWZI, 2026-12-29). Safe to run again. Run it before the site update.
begin;

-- the same keys and prices as FURNITURE in src/economy.js
create or replace function hartna_furniture(p_ref text) returns int
language sql immutable set search_path = public as $$
  select f.price from (values
    ('plant', 25), ('rug', 40), ('curtains', 40), ('lamps', 40), ('tray', 60), ('wall', 60), ('hobby', 60), ('wardrobe', 120),
    ('desk', 150), ('bed', 200), ('majlis', 250), ('kitchen', 250), ('corner', 300)
  ) f(key, price) where f.key = p_ref
$$;

create unique index if not exists items_furniture_once on items (owner, ref) where type = 'furniture';

-- Small changes to functions that later migrations have rewritten: change the live text, and stop if it is not as expected.
do $do$
declare f regprocedure; def text; old text; new text;
begin
  for f, old, new in values
    ('hartna_price(text,text)'::regprocedure, 'else null end', 'when ''furniture'' then hartna_furniture(p_ref) else null end'),
    ('buy(text,text,text)', 'if p_type in (''stall'', ''shop'') and not exists', 'if p_type in (''stall'', ''shop'', ''furniture'') and not exists'),
    ('buy(text,text,text)', 'if p_type = ''mallshop'' and exists (', 'if p_type = ''furniture'' and exists (select 1 from items where owner = r.username and type = ''furniture'' and ref = p_ref) then
    raise exception ''already owned'';
  end if;
  if p_type = ''mallshop'' and exists (')
  loop
    def := pg_get_functiondef(f);
    if position(new in def) > 0 then continue; end if;
    if position(old in def) = 0 then raise exception '% is not as expected', f; end if;
    execute replace(def, old, new);
  end loop;
end $do$;

commit;
notify pgrst, 'reload schema';
