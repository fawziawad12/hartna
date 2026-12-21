-- مدينتنا: المتجر شغّال (2026-12-21)
--  * كل الحسابات بترجع 0
--  * كل تعليق +5 (لحد 10 تعليقات باليوم) · منشن بالستوري +50 (الأدمن بيعطيها من حسابي ← أدمن)
--  * البسطة والدكان وكبّر بيتك: كل وحدة مرة وحدة بس · السيارة والعمارة والبرج: لبعدين
--  * اعرض بيتك للبيع لكل الناس أو لصاحب معيّن بس
--  * رابط خاص للأدمن بيدخل كأنه ساكن بدون تسجيل دخول
-- Run this whole file once in Supabase → SQL Editor. Safe to run again (but it zeroes money every time).

-- ---------- 1. everybody starts again from 0 -----------------------------------------
update players set balance = 0, balance_at = now();

-- ---------- 2. prices: car / building / tower are not for sale yet -------------------
create or replace function hartna_price(p_type text, p_ref text default null) returns int
language sql immutable as $$
  select case p_type
    when 'stall' then 500 when 'shop' then 3000 when 'floor' then 8000 when 'house' then 12000
    when 'outfit' then case p_ref when 'thobe' then 800 when 'abaya' then 800 when 'jalabiya' then 1200
                                  when 'casual' then 400 when 'gold' then 20000 else null end
    else null end
$$;

-- ---------- 3. sessions: a normal login OR the admin's private preview link ----------
alter table players add column if not exists preview_hash text;
alter table items add column if not exists for_sale_to text;

create or replace function hartna_me(p_token text) returns players
language plpgsql stable security definer set search_path = public as $$
declare r players; h text := encode(extensions.digest(coalesce(p_token, ''), 'sha256'), 'hex');
begin
  select * into r from players where session_hash = h or preview_hash = h limit 1;
  if not found then raise exception 'not logged in' using errcode = '28000'; end if;
  return r;
end $$;

-- the private link's key (only its hash is stored here)
insert into settings values ('preview_key_hash', 'b007abb57c03c178b719c3095da7fa3c76ff39f2ef589589d97f0e869eca5449')
  on conflict (key) do update set value = excluded.value;

create or replace function login_preview(p_key text, p_username text) returns json
language plpgsql security definer set search_path = public as $$
declare u text := hartna_norm(p_username); tok text;
begin
  if not exists (select 1 from settings where key = 'preview_key_hash'
                 and value = encode(extensions.digest(coalesce(p_key, ''), 'sha256'), 'hex')) then
    raise exception 'not admin';
  end if;
  if not exists (select 1 from players where username = u) then raise exception 'bad username'; end if;
  tok := encode(extensions.gen_random_bytes(24), 'hex');
  -- its own column, so the real player's phone stays logged in too
  update players set preview_hash = encode(extensions.digest(tok, 'sha256'), 'hex') where username = u;
  return json_build_object('status', 'ok', 'token', tok, 'username', u);
end $$;

-- ---------- 4. buying: stall, shop and one extra floor only once ----------------------
create or replace function buy(p_token text, p_type text, p_ref text default null) returns json
language plpgsql security definer set search_path = public as $$
declare r players := hartna_me(p_token); price int := hartna_price(p_type, p_ref); b numeric; lot int;
begin
  if price is null then raise exception 'unknown item'; end if;
  if p_type = 'outfit' and exists (select 1 from items where owner = r.username and type = 'outfit' and ref = p_ref) then
    raise exception 'already owned';
  end if;
  if p_type in ('stall', 'shop', 'floor') and exists (select 1 from items where owner = r.username and type = p_type) then
    raise exception 'already owned';
  end if;
  if p_type in ('floor', 'stall', 'shop') and not exists (select 1 from items where owner = r.username and type in ('home', 'house')) then
    raise exception 'you need a house first';
  end if;
  perform pg_advisory_xact_lock(42);              -- one purchase at a time (lots, balances)
  b := hartna_settle(r.username);
  if b < price then raise exception 'not enough money'; end if;
  update players set balance = balance - price where username = r.username;
  if p_type = 'house' then lot := hartna_free_lot(); end if;
  insert into items (owner, type, ref, plot_index) values (r.username, p_type, p_ref, lot);
  if p_type = 'outfit' then update players set outfit = p_ref where username = r.username; end if;
  return my_profile(p_token);
end $$;

-- ---------- 5. house market: for everybody, or only for one friend ---------------------
drop function if exists list_house(text, bigint, int);
create or replace function list_house(p_token text, p_item bigint, p_price int, p_to text default null) returns json
language plpgsql security definer set search_path = public as $$
declare r players := hartna_me(p_token); friend text := nullif(hartna_norm(p_to), '');
begin
  if friend is not null and not exists (select 1 from players where username = friend) then raise exception 'bad username'; end if;
  if friend = r.username then raise exception 'already yours'; end if;
  update items set for_sale = p_price, for_sale_to = case when p_price is null then null else friend end
   where id = p_item and owner = r.username and type in ('home', 'house');
  if not found then raise exception 'not your house'; end if;
  return my_profile(p_token);
end $$;

create or replace function buy_house(p_token text, p_item bigint) returns json
language plpgsql security definer set search_path = public as $$
declare r players := hartna_me(p_token); it items; b numeric;
begin
  perform pg_advisory_xact_lock(42);
  select * into it from items where id = p_item and for_sale is not null and type in ('home', 'house') for update;
  if not found then raise exception 'not for sale'; end if;
  if it.owner = r.username then raise exception 'already yours'; end if;
  if it.for_sale_to is not null and it.for_sale_to <> r.username then raise exception 'not for sale'; end if;
  b := hartna_settle(r.username);
  perform hartna_settle(it.owner);
  if b < it.for_sale then raise exception 'not enough money'; end if;
  update players set balance = balance - it.for_sale where username = r.username;
  update players set balance = balance + it.for_sale where username = it.owner;
  update items set owner = r.username, for_sale = null, for_sale_to = null, bought_at = now() where id = it.id;
  return my_profile(p_token);
end $$;

-- ---------- 6. the map + my profile also say who a house is offered to -----------------
create or replace function get_city() returns json
language sql stable security definer set search_path = public as $$
  select json_build_object(
    'followers', coalesce((select value::int from settings where key = 'followers'), (select count(*) from players)),
    'instagram', (select value from settings where key = 'instagram'),
    'now', now(),
    'residents', coalesce((select json_agg(json_build_object(
        'username', p.username, 'name', p.display_name, 'number', p.number, 'age', p.age,
        'outfit', p.outfit, 'joinedAt', p.joined_at, 'verified', p.verified,
        'balance', round(p.balance, 2), 'balanceAt', p.balance_at, 'income', hartna_income(p.username),
        'assets', coalesce((select json_agg(json_build_object('id', i.id, 'type', i.type, 'ref', i.ref,
                   'plotIndex', i.plot_index, 'forSale', i.for_sale, 'forSaleTo', i.for_sale_to) order by i.id)
                   from items i where i.owner = p.username), '[]'::json)
      ) order by p.number) from players p), '[]'::json)
  )
$$;

create or replace function my_profile(p_token text) returns json
language plpgsql stable security definer set search_path = public as $$
declare r players := hartna_me(p_token);
begin
  return json_build_object('username', r.username, 'name', r.display_name, 'age', r.age, 'outfit', r.outfit,
    'number', r.number, 'balance', round(hartna_balance(r), 2), 'income', hartna_income(r.username),
    'hasPassword', r.pw_hash is not null,
    'assets', coalesce((select json_agg(json_build_object('id', i.id, 'type', i.type, 'ref', i.ref,
               'plotIndex', i.plot_index, 'forSale', i.for_sale, 'forSaleTo', i.for_sale_to) order by i.id)
               from items i where i.owner = r.username), '[]'::json));
end $$;

-- ---------- 7. comments: +5 each (at most 10 a day) ----------------------------------
create or replace function hartna_ingest_comment(p_id text, p_username text, p_media text, p_text text, p_time timestamptz)
returns void language plpgsql security definer set search_path = public as $$
declare u text := hartna_norm(p_username); today int;
begin
  if u = '' or exists (select 1 from comments where id = p_id) then return; end if;
  if u = (select value from settings where key = 'instagram') then return; end if; -- the account itself
  insert into comments (id, username, media_id, text, created_at) values (p_id, u, p_media, p_text, p_time);
  perform hartna_add_resident(u, null, coalesce(p_time, now()));
  update login_codes set verified = true
   where username = u and expires > now() and position(code in upper(coalesce(p_text, ''))) > 0;
  select count(*) into today from comments where username = u and rewarded and created_at > now() - interval '1 day';
  if today < 10 then
    perform hartna_settle(u);
    update players set balance = balance + 5, comments = comments + 1 where username = u;
    update comments set rewarded = true where id = p_id;
  end if;
end $$;

-- ---------- permissions -------------------------------------------------------------
revoke all on function login_preview(text, text), list_house(text, bigint, int, text) from public;
grant execute on function login_preview(text, text), list_house(text, bigint, int, text), buy(text, text, text),
  buy_house(text, bigint), get_city(), my_profile(text) to anon, authenticated;
