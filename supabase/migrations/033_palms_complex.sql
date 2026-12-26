-- FAWZI, 2026-12-26: a third apartment complex, مجمّع النخيل, apartments 301-500, for the people who join after the
-- mall and the first two complexes (1-300) are full. Everybody's apartment number stays as it is.
-- Run once, together with the site update, after FAWZI approves the preview. Safe to run twice.
create or replace function hartna_free_apartment() returns int
language sql stable security definer set search_path = public as $$
  select g from generate_series(1, 500) g
   where not exists (select 1 from items where type = 'apartment' and ref = g::text) order by g limit 1
$$;
revoke all on function hartna_free_apartment() from public, anon, authenticated;

-- whoever joined while everything was full comes first, in the order they joined; new people come after them
do $$
declare u text; n int;
begin
  if hartna_price('apartment') is not null then return; end if; -- apartments are sold now, not given
  perform pg_advisory_xact_lock(42);              -- the same lock as hartna_add_resident and buy
  for u in select username from players p
            where username is distinct from (select value from settings where key = 'instagram')
              and not exists (select 1 from items where owner = p.username and type in ('home', 'house', 'apartment'))
            order by joined_at, number loop
    n := hartna_free_apartment();
    exit when n is null;
    insert into items (owner, type, ref) values (u, 'apartment', n::text);
  end loop;
end $$;

select p.number, p.username, i.ref as apartment,
       (select count(*) from players q where not exists (select 1 from items where owner = q.username and type in ('home', 'house', 'apartment'))) as still_without_a_home
  from items i join players p on p.username = i.owner
 where i.type = 'apartment' and i.ref::int > 300 order by i.ref::int;
