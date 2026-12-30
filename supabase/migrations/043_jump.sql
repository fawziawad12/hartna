-- Players see each other jump: walk() may also hear how many ms ago a jump started, and passes the moment on as a
-- fifth number of that step. Pages from before call it with four values as always. Run this BEFORE the site is deployed.
begin;
drop function if exists walk(text, real, real, real);
create or replace function walk(p_token text, p_x real, p_z real, p_yaw real, p_jump int default null) returns json
language plpgsql security definer set search_path = public as $$
declare
  u text := (hartna_me(p_token)).username;
  ms bigint := extract(epoch from clock_timestamp()) * 1000;
  -- the size of the map (src/ground.js); NaN counts as the largest number, so it is cut off too
  px real := greatest(-215, least(330, coalesce(p_x, 0)));
  pz real := greatest(-140, least(140, coalesce(p_z, 0)));
  step jsonb := jsonb_build_array(ms, round(px::numeric, 2), round(pz::numeric, 2), round(greatest(-7, least(7, coalesce(p_yaw, 0)))::numeric, 2))
    || case when p_jump between 0 and 5000 then jsonb_build_array(ms - p_jump) else '[]'::jsonb end;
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
revoke all on function walk(text, real, real, real, int) from public;
grant execute on function walk(text, real, real, real, int) to anon, authenticated;
commit;
notify pgrst, 'reload schema';
