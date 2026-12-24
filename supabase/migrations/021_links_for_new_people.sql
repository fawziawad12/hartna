-- مدينتنا: كل واحد جديد بيعلّق على أي فيديو بينبعتله رابط دخوله عالخاص، بدون كود.
-- hartna_links_due() is the list for the hourly check: whom to DM now. It holds
--   people who became residents after links_from, and people who commented a code after it,
-- who haven't got in and got no link. Earlier residents stay out until FAWZI says so (move links_from back for that).
-- Ten a time, oldest first, so that Instagram doesn't take us for spam.
begin;

insert into settings (key, value) values ('links_from', '2026-12-24 11:04:00+00') on conflict (key) do nothing;

create or replace function hartna_links_due() returns table (username text, asked_at timestamptz)
language sql stable security definer set search_path = public as $$
  with start as (select value::timestamptz as t from settings where key = 'links_from'),
  waiting as (
    select p.username, p.created_at as at from players p, start where p.created_at >= start.t and not p.verified
    union all
    select c.claimed_by, c.expires - interval '3 days' from login_codes c, start
     where c.verified and c.claimed_by is not null and c.expires > now() and c.expires - interval '3 days' >= start.t
  )
  select w.username, max(w.at) from waiting w
   where not exists (select 1 from login_links l where l.username = w.username and l.created_at >= w.at)
   group by 1 order by 2 limit 10
$$;
revoke all on function hartna_links_due() from public, anon, authenticated;

commit;
