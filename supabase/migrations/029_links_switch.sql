-- A switch for the login links by DM: settings.links_per_check is how many one check may send, 0 = none.
-- Instagram asked madinatna.city to confirm it is human on 2026-12-25, so it starts at 0.
insert into settings (key, value) values ('links_per_check', '0')
  on conflict (key) do update set value = excluded.value;
create or replace function hartna_links_due() returns table (username text, asked_at timestamptz, who text)
language sql stable security definer set search_path = public as $$
  with start as (select value::timestamptz as t from settings where key = 'links_from'),
  -- how many links one check may send; 0 stops everything
  cap as (select coalesce((select value::int from settings where key = 'links_per_check'), 10) as n),
  waiting as (
    select p.username, p.created_at as at from players p, start where p.created_at >= start.t and not p.verified
    union all
    select c.claimed_by, c.expires - interval '3 days' from login_codes c, start
     where c.verified and c.claimed_by is not null and c.expires > now() and c.expires - interval '3 days' >= start.t
  ),
  fresh as (
    select w.username, max(w.at) as at from waiting w
     where not exists (select 1 from login_links l where l.username = w.username and l.kind = 'dm' and l.created_at >= w.at)
     group by 1 order by 2 limit (select n from cap)
  ),
  room as (
    -- 40 minutes, so that the links of the previous hourly check do not count against this one
    select greatest(0, (select n from cap) - (select count(*) from fresh)
      - (select count(*) from login_links l where l.kind = 'dm' and l.created_at > now() - interval '40 minutes')) as n
  ),
  earlier as (
    select p.username, coalesce(max(c.created_at), p.created_at) as at,
           coalesce(bool_or(c.text ~* 'HRT-?[0-9]'), false) as asked
      from players p left join comments c on c.username = p.username
     where not p.verified and p.session_hash is null and p.pw_hash is null
       and p.username not in ('fawzi_1_1', 'fawzi_fmd', 'whatif_dream')
       and not exists (select 1 from login_links l where l.username = p.username and l.kind = 'dm')
       and not exists (select 1 from fresh f where f.username = p.username)
     group by p.username, p.created_at
     order by 3 desc, 2 desc, 1 limit (select n from room)
  )
  select f.username, f.at, 'new' from fresh f
  union all
  select e.username, e.at, 'earlier' from earlier e
$$;
revoke all on function hartna_links_due() from public, anon, authenticated;
