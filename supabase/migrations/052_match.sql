-- The match in the stadium: for 24 hours every comment «1» is a goal for Madrid and every «2» one for Barcelona.
-- This file only prepares it. It begins with   select hartna_match_start(24);   and ends by itself.
-- To stop it earlier:   update settings set value = now()::text where key = 'match_until';
--
-- On the page the match is a row of plays of 30 seconds (src/match.js). Every minute the comments that came in are
-- given to the next plays, so everybody sees the same goal at the same moment. When many wait, one play brings several.
begin;
create table if not exists match_slots (
  slot   bigint primary key,        -- seconds since 1970 / 30
  team   int not null,              -- 0 Madrid, 1 Barcelona
  goals  int not null,
  who    text[] not null
);
create table if not exists match_goals (
  comment_id text primary key,
  username   text not null,
  team       int not null,
  at         timestamptz not null,
  slot       bigint                 -- null: waits for a play
);
create index if not exists match_goals_slot on match_goals (slot);
create index if not exists comments_created_at on comments (created_at);
alter table match_slots enable row level security;
alter table match_goals enable row level security;

-- 0 = Madrid, 1 = Barcelona, null = neither or both
create or replace function hartna_match_team(p_text text) returns int
language sql immutable set search_path = public as $$
  with t as (select translate(coalesce(p_text, ''), '٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹', '01234567890123456789') as x),
  d as (select x, regexp_replace(x, '[^0-9]', '', 'g') as n, x ~* 'مدريد|ريال|madrid' as m, x ~* 'برش|برسا|barc|barsa' as b from t)
  select case when x ~* 'hrt' then null when n ~ '^1+$' and not b then 0 when n ~ '^2+$' and not m then 1
              when n = '' and m and not b then 0 when n = '' and b and not m then 1 end from d
$$;

create or replace function hartna_match_start(p_hours numeric) returns void
language plpgsql security definer set search_path = public as $$
begin
  delete from match_slots;
  delete from match_goals;
  insert into settings values ('match_from', now()::text), ('match_until', (now() + p_hours * interval '1 hour')::text)
    on conflict (key) do update set value = excluded.value;
end $$;

-- every minute
create or replace function hartna_match_tick() returns void
language plpgsql security definer set search_path = public as $$
declare
  f timestamptz := (select value from settings where key = 'match_from')::timestamptz;
  t timestamptz := (select value from settings where key = 'match_until')::timestamptz;
  s bigint; cur bigint := floor(extract(epoch from now()) / 30); side int; n int; waiting int; ids text[]; names text[];
begin
  -- comments written in time can still come in late
  if f is null or t is null or now() > t + interval '1 day' then return; end if;
  perform pg_advisory_xact_lock(52);
  insert into match_goals (comment_id, username, team, at)
    select id, username, hartna_match_team(text), created_at from comments
     where created_at >= f and created_at < t and hartna_match_team(text) is not null
    on conflict do nothing;
  if now() >= t then
    update match_goals set slot = cur where slot is null;
    return;
  end if;
  for s in cur + 2 .. cur + 4 loop
    continue when exists (select 1 from match_slots where slot = s) or s * 30 >= extract(epoch from t);
    select count(*) into waiting from match_goals where slot is null;
    exit when waiting = 0;
    n := ceil(waiting / 8.0);
    select team into side from match_goals where slot is null order by at, comment_id limit 1;
    select array_agg(comment_id order by at, comment_id), array_agg(username order by at, comment_id) into ids, names
      from (select * from match_goals where slot is null and team = side order by at, comment_id limit n) q;
    update match_goals set slot = s where comment_id = any (ids);
    insert into match_slots values (s, side, array_length(ids, 1), names[1:3]);
  end loop;
end $$;

-- What the page shows. goals: [play, team, how many, who]; base: the score before the first of these plays.
-- fans: everybody who wrote 1 or 2, with the team they chose first, in the order in which they came.
create or replace function get_match(p_fans boolean default false) returns json
language plpgsql stable security definer set search_path = public as $$
declare
  f timestamptz := (select value from settings where key = 'match_from')::timestamptz;
  t timestamptz := (select value from settings where key = 'match_until')::timestamptz;
  first bigint := floor(extract(epoch from now()) / 30) - 12; over boolean := now() >= t;
begin
  if f is null or t is null or now() > t + interval '1 day' then return null; end if;
  return json_build_object(
    'now', (extract(epoch from clock_timestamp()) * 1000)::bigint,
    'from', extract(epoch from f), 'until', extract(epoch from t),
    'base', (select json_build_array(count(*) filter (where team = 0), count(*) filter (where team = 1))
               from match_goals where slot < first or (over and slot is not null)),
    'goals', case when over then '[]'::json else
      (select coalesce(json_agg(json_build_array(slot, team, goals, who) order by slot), '[]'::json) from match_slots where slot >= first) end,
    'fans', case when p_fans then
      (select coalesce(json_agg(json_build_array(username, team) order by at), '[]'::json)
         from (select * from (select distinct on (username) username, team, at from match_goals order by username, at, comment_id) a order by at limit 6000) b) end);
end $$;

revoke all on function hartna_match_team(text), hartna_match_start(numeric), hartna_match_tick(), get_match(boolean) from public, anon, authenticated;
grant execute on function get_match(boolean) to anon, authenticated;
select cron.schedule('hartna-match', '* * * * *', 'select hartna_match_tick()');
commit;
notify pgrst, 'reload schema';
