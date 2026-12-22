-- مدينتنا: المجمع التجاري + لوحة أغنى 3 سكان بالأسبوع
--  * 100 شقة للي ما عندهم بيت: يعلّق «شقة» بعد تشغيل هالملف وبياخد شقة، لحد ما يمتلي المجمع
--    اللي عنده بيت بياخد بس مكافأة التعليق. وواحد جديد أول تعليق إله «شقة» بياخد شقة بدل البيت (مش الاثنين)
--    (لو بدنا إياها بمصاري: حط سعر بـ apartment_price تحت، وساعتها بتنشرى من الموقع وما بتنعطى بالتعليق)
--  * 20 محل بمصاري اللعبة (10,000، +30 بالساعة)، محل واحد لكل ساكن
--  * اللوحة بتتجدد كل يوم جمعة الساعة 8 المسا بتوقيت الأردن
-- Run once in Supabase → SQL Editor, only when the mall goes live: get_city() starts to return
-- "mall", and that is what makes the site show it. Safe to run again.
-- Does not touch hartna_ingest_comment (the daily limit of paid comments lives there).

insert into settings values ('mall_open', now()::text) on conflict (key) do nothing;
-- 0 = free for a comment. Any other number = sold on the site at that price.
insert into settings values ('apartment_price', '0') on conflict (key) do nothing;
-- accounts of the city's owner stay off the billboard (comma separated, no spaces)
insert into settings values ('board_exclude', 'fawzi_1_1') on conflict (key) do nothing;

-- one owner per apartment / shop, and one of each per person (the unit number is in items.ref)
create unique index if not exists items_mall_unit on items (type, ref) where type in ('apartment', 'mallshop');
create unique index if not exists items_mall_owner on items (type, owner) where type in ('apartment', 'mallshop');

create table if not exists weekly_top (
  closed_at  timestamptz not null,
  rank       int not null,
  username   text not null references players(username) on update cascade on delete cascade,
  wealth     bigint not null,
  primary key (closed_at, rank)
);
alter table weekly_top enable row level security;

-- ---------- prices and income (keep in sync with src/economy.js) ----------------------
create or replace function hartna_price(p_type text, p_ref text default null) returns int
language sql stable security definer set search_path = public as $$
  select case p_type
    when 'stall' then 500 when 'shop' then 3000 when 'floor' then 8000 when 'house' then 12000
    when 'mallshop' then 10000
    when 'apartment' then nullif((select value::int from settings where key = 'apartment_price'), 0)
    when 'outfit' then case p_ref when 'thobe' then 800 when 'abaya' then 800 when 'jalabiya' then 1200
                                  when 'casual' then 400 when 'gold' then 20000 else null end
    else null end
$$;

create or replace function hartna_income(p_username text) returns numeric
language sql stable security definer set search_path = public as $$
  select 6 - 2
    + 4 * greatest(count(*) filter (where type in ('home', 'house')) - 1, 0)
    + coalesce(sum(case type when 'stall' then 4 when 'shop' then 15 when 'mallshop' then 30
        when 'building' then 120 when 'tower' then 600 else 0 end), 0)
  from items where owner = p_username
$$;

create or replace function hartna_free_apartment() returns int
language sql stable security definer set search_path = public as $$
  select g from generate_series(1, 100) g
   where not exists (select 1 from items where type = 'apartment' and ref = g::text) order by g limit 1
$$;

-- ---------- buying: as in 007, plus the mall shops --------------------------------------
create or replace function buy(p_token text, p_type text, p_ref text default null) returns json
language plpgsql security definer set search_path = public as $$
declare r players := hartna_me(p_token); price int := hartna_price(p_type, p_ref); b numeric; lot int;
begin
  if price is null then raise exception 'unknown item'; end if;
  if p_type = 'mallshop' and (p_ref is null or p_ref !~ '^([1-9]|1[0-9]|20)$') then raise exception 'unknown item'; end if;
  if p_type = 'outfit' and exists (select 1 from items where owner = r.username and type = 'outfit' and ref = p_ref) then
    raise exception 'already owned';
  end if;
  if p_type in ('floor', 'stall', 'shop') and not exists (select 1 from items where owner = r.username and type in ('home', 'house')) then
    raise exception 'you need a house first';
  end if;
  perform pg_advisory_xact_lock(42);              -- one purchase at a time (lots, balances)
  if p_type in ('stall', 'shop', 'floor', 'mallshop', 'apartment') and exists (select 1 from items where owner = r.username and type = p_type) then
    raise exception 'already owned';
  end if;
  if p_type = 'mallshop' and exists (select 1 from items where type = 'mallshop' and ref = p_ref) then
    raise exception 'already sold';
  end if;
  if p_type = 'apartment' then
    p_ref := hartna_free_apartment()::text;
    if p_ref is null then raise exception 'mall is full'; end if;
  end if;
  b := hartna_settle(r.username);
  if b < price then raise exception 'not enough money'; end if;
  update players set balance = balance - price where username = r.username;
  if p_type = 'house' then lot := hartna_free_lot(); end if;
  insert into items (owner, type, ref, plot_index) values (r.username, p_type, p_ref, lot);
  if p_type = 'outfit' then update players set outfit = p_ref where username = r.username; end if;
  return my_profile(p_token);
end $$;

-- a free home goes to whoever joins while one of the 100 lots is empty (before: only while number <= 100),
-- so a home given up for an apartment goes to the next new resident
create or replace function hartna_add_resident(p_username text, p_name text default null, p_joined timestamptz default now())
returns players language plpgsql security definer set search_path = public as $$
declare u text := hartna_norm(p_username); n int; lot int; r players;
begin
  if u = '' then raise exception 'empty username'; end if;
  select * into r from players where username = u;
  if found then return r; end if;
  select coalesce(max(number), 0) + 1 into n from players;
  insert into players (username, number, display_name, joined_at, balance_at)
    values (u, n, nullif(trim(p_name), ''), p_joined, p_joined) returning * into r;
  select g into lot from generate_series(1, 100) g where not exists (select 1 from items where plot_index = g) order by g limit 1;
  if lot is not null then
    insert into items (owner, type, plot_index, bought_at) values (u, 'home', lot, p_joined);
  end if;
  return r;
end $$;
revoke all on function hartna_add_resident(text, text, timestamptz) from public, anon, authenticated;

-- ---------- free apartments for comments with «شقة», earliest first, until the mall is full -----------------------
create or replace function hartna_give_apartments() returns void
language plpgsql security definer set search_path = public as $$
declare u text; n int; opened timestamptz := (select value::timestamptz from settings where key = 'mall_open');
begin
  if hartna_price('apartment') is not null then return; end if;
  perform pg_advisory_xact_lock(42);
  for u in select c.username from comments c join players p on p.username = c.username
            where c.text ~ 'شق[ةه]' and c.created_at >= opened
              and not exists (select 1 from items i where i.type = 'apartment' and i.owner = c.username)
              and (not exists (select 1 from items i where i.type in ('home', 'house') and i.owner = c.username)
                -- somebody new whose very first comment asks for an apartment: it replaces the free home
                or (p.joined_at >= opened and c.created_at = p.joined_at
                    and not exists (select 1 from comments e where e.username = c.username and e.created_at < c.created_at)
                    and not exists (select 1 from items i where i.owner = c.username and i.type <> 'home')))
            group by c.username order by min(c.created_at), c.username loop
    n := hartna_free_apartment();
    exit when n is null;
    delete from items where owner = u and type = 'home';
    insert into items (owner, type, ref) values (u, 'apartment', n::text);
  end loop;
end $$;

-- ---------- the billboard ----------------------------------------------------------------
-- wealth = live money (balance + income since it was last settled) + the price of everything bought;
-- otherwise spending would push people off the board. Gifts (home, apartment) count as 0.
create or replace function hartna_wealth(p players) returns bigint
language sql stable security definer set search_path = public as $$
  select floor(hartna_balance(p) + coalesce((select sum(coalesce(hartna_price(i.type, i.ref), 0)) from items i where i.owner = p.username), 0))::bigint
$$;

create or replace function hartna_close_week() returns void
language sql security definer set search_path = public as $$
  insert into weekly_top (closed_at, rank, username, wealth)
  select now(), row_number() over (order by w desc, number), username, w
    from (select p.username, p.number, hartna_wealth(p) w from players p
           where p.username is distinct from (select value from settings where key = 'instagram')
             and p.username <> all (string_to_array(coalesce((select value from settings where key = 'board_exclude'), ''), ','))) t
   where w > 0 order by w desc, number limit 3
$$;

create or replace function get_city() returns json
language sql stable security definer set search_path = public as $$
  select json_build_object(
    'followers', coalesce((select value::int from settings where key = 'followers'), (select count(*) from players)),
    'instagram', (select value from settings where key = 'instagram'),
    'now', now(),
    'mall', json_build_object('apartmentPrice', coalesce(hartna_price('apartment'), 0), 'top', coalesce((select json_agg(json_build_object('username', username, 'wealth', wealth) order by rank)
              from weekly_top where closed_at = (select max(closed_at) from weekly_top)), '[]'::json)),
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

revoke all on function hartna_free_apartment(), hartna_give_apartments(), hartna_wealth(players), hartna_close_week() from public, anon, authenticated;
grant execute on function buy(text, text, text), get_city() to anon, authenticated;

-- the billboard starts with today's real top 3; after that it changes every Friday
do $$ begin if not exists (select 1 from weekly_top) then perform hartna_close_week(); end if; end $$;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('hartna-apartments', '* * * * *', 'select hartna_give_apartments()');
    perform cron.schedule('hartna-week', '0 17 * * 5', 'select hartna_close_week()'); -- Friday 20:00 in Amman (UTC+3)
  end if;
end $$;

select (select json_agg(json_build_object('username', username, 'wealth', wealth) order by rank) from weekly_top) as board,
       (select count(*) from players) as residents,
       position('today < 5' in pg_get_functiondef('hartna_ingest_comment(text,text,text,text,timestamptz)'::regprocedure)) > 0 as cap5;
