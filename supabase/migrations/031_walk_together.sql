-- مدينتنا: كل ساكن بيمشي بشخصيته، واللي بيمشوا بنفس الوقت بيشوفوا بعض
-- Only adds one small table and three functions; nothing that exists changes. To take it out again:
--   drop function walk(text, real, real, real), walkers(), walk_stop(text), hartna_walkers(text, int); drop table walkers;
begin;

-- who is walking now and their last steps: [[ms, x, z, yaw], ...], newest last. Nothing here needs to
-- survive a restart, so it is unlogged (no backup traffic).
create unlogged table if not exists walkers (
  username text primary key references players(username) on update cascade on delete cascade,
  x        real not null,
  z        real not null,
  at       timestamptz not null default now(),
  steps    jsonb not null default '[]'
);
alter table walkers enable row level security;
revoke all on walkers from public, anon, authenticated;

-- everybody walking except p_me, with their last p_steps steps. Not heard from for 12 seconds = gone.
create or replace function hartna_walkers(p_me text, p_steps int) returns json
language sql stable security definer set search_path = public as $$
  select coalesce(json_agg(json_build_array(w.username,
           (select json_agg(s.v order by s.n) from jsonb_array_elements(w.steps) with ordinality s(v, n)
             where s.n > jsonb_array_length(w.steps) - p_steps))), '[]'::json)
    from (select * from walkers where at > now() - interval '12 seconds' and username is distinct from p_me
           order by at desc limit 60) w
$$;

-- a player says where they stand and hears where the others are. The login decides who is moved.
create or replace function walk(p_token text, p_x real, p_z real, p_yaw real) returns json
language plpgsql security definer set search_path = public as $$
declare
  u text := (hartna_me(p_token)).username;
  ms bigint := extract(epoch from clock_timestamp()) * 1000;
  -- the size of the map (src/ground.js); NaN counts as the largest number, so it is cut off too
  px real := greatest(-215, least(100, coalesce(p_x, 0)));
  pz real := greatest(-100, least(100, coalesce(p_z, 0)));
  step jsonb := jsonb_build_array(ms, round(px::numeric, 2), round(pz::numeric, 2), round(greatest(-7, least(7, coalesce(p_yaw, 0)))::numeric, 2));
  n int; near real;
begin
  insert into walkers as w (username, x, z, at, steps) values (u, px, pz, now(), jsonb_build_array(step))
    on conflict (username) do update set x = excluded.x, z = excluded.z, at = excluded.at,
      steps = case when w.at < now() - interval '12 seconds' then excluded.steps
                   when jsonb_array_length(w.steps) >= 10 then (w.steps - 0) || excluded.steps
                   else w.steps || excluded.steps end;
  if random() < 0.02 then delete from walkers where at < now() - interval '1 minute'; end if;
  select count(*), min(sqrt((x - px) ^ 2 + (z - pz) ^ 2)) into n, near
    from walkers where at > now() - interval '12 seconds' and username <> u;
  return json_build_object('now', ms, 'people', hartna_walkers(u, 4), 'wait',
    case when n = 0 then 3000 when near > 70 then 1500 when n < 12 then 500 when n < 30 then 1000 else 2000 end);
end $$;

-- the same for somebody who only looks at the city
create or replace function walkers() returns json
language plpgsql volatile security definer set search_path = public as $$
declare r json := hartna_walkers(null, 10);
begin
  return json_build_object('now', (extract(epoch from clock_timestamp()) * 1000)::bigint, 'people', r,
    'wait', case when json_array_length(r) = 0 then 20000 else 4000 end);
end $$;

create or replace function walk_stop(p_token text) returns void
language plpgsql security definer set search_path = public as $$
begin
  delete from walkers where username = (hartna_me(p_token)).username;
end $$;

revoke all on function hartna_walkers(text, int) from public, anon, authenticated;
revoke all on function walk(text, real, real, real), walkers(), walk_stop(text) from public;
grant execute on function walk(text, real, real, real), walkers(), walk_stop(text) to anon, authenticated;

commit;
notify pgrst, 'reload schema';
