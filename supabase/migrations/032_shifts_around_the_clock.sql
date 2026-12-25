-- مدينتنا: الدوام موزّع على 24 ساعة، عشان المدينة يضل فيها حركة ليل نهار.
-- Until now everybody's 8-hour shift was 8:00 to 16:00 in Jordan (026_work_hours.sql), so the whole city stopped together.
-- Now the hour a shift starts depends on the resident's number, so a third of the city is on its shift at any hour.
-- Nothing else changes: still 8 hours a day, 4 more from every visit, the same income and food.
-- Keep in sync with shiftStart in src/economy.js.
begin;

-- everything earned until now is counted under the old shift first
select count(hartna_settle(username)) from players;

-- the hour of the UTC day; 7 has no factor in common with 24, so neighbours get hours far apart and all 24 are used equally
create or replace function hartna_shift_start(p_number int) returns int
language sql immutable as $$ select (p_number * 7) % 24 $$;

-- hours of daily shift from the epoch until p_at; two of these subtracted are the shift hours between them
create or replace function hartna_shift_hours(p_at timestamptz, p_start int) returns numeric
language sql immutable as $$
  select floor(h / 24) * 8 + least(h - floor(h / 24) * 24, 8) from (select extract(epoch from p_at) / 3600 - p_start as h) x
$$;

-- when p_hours of overtime (4 for a visit) counted from p_at end: hours inside the shift don't count against them
create or replace function hartna_overtime_end(p_at timestamptz, p_start int, p_hours numeric) returns timestamptz
language sql immutable as $$
  select p_at + make_interval(secs => 3600 * (p_hours + case when h < 8 then 8 - h when h + p_hours > 24 then 8 else 0 end)::float8)
    from (select x - floor(x / 24) * 24 as h from (select extract(epoch from p_at) / 3600 - p_start as x) y) z
$$;

create or replace function hartna_balance(p players) returns numeric
language sql stable set search_path = public as $$
  select p.balance + hartna_income(p.username) * (shift + overtime) - 2 * shift
    from (select hartna_shift_hours(now(), s) - hartna_shift_hours(p.balance_at, s) as shift,
                 extract(epoch from (o - p.balance_at)) / 3600 - (hartna_shift_hours(o, s) - hartna_shift_hours(p.balance_at, s)) as overtime
            from (select greatest(p.balance_at, least(now(), coalesce(p.work_until, p.balance_at))) as o,
                         hartna_shift_start(p.number) as s) a) b
$$;

create or replace function visit(p_token text) returns json
language plpgsql security definer set search_path = public as $$
declare r players := hartna_me(p_token);
begin
  perform hartna_settle(r.username);
  update players set work_until = hartna_overtime_end(now(), hartna_shift_start(r.number), 4) where username = r.username;
  return my_profile(p_token);
end $$;

-- whoever is on overtime right now keeps the hours they have left, around their new shift
update players set work_until = hartna_overtime_end(now(), hartna_shift_start(number),
    extract(epoch from (work_until - now())) / 3600 - (hartna_shift_hours(work_until) - hartna_shift_hours(now())))
  where work_until > now();

drop function hartna_overtime_end(timestamptz);
drop function hartna_shift_hours(timestamptz);

revoke all on function hartna_balance(players), hartna_shift_start(int), hartna_shift_hours(timestamptz, int), hartna_overtime_end(timestamptz, int, numeric) from public, anon, authenticated;
revoke all on function visit(text) from public;
grant execute on function visit(text) to anon, authenticated;

commit;
notify pgrst, 'reload schema';
