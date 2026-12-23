-- FAWZI, 2026-12-23: when the 100 free houses are taken, every new resident gets a free apartment instead,
-- without having to write «شقة». Same function as in 011 plus the apartment part. Safe to run twice.
-- When the 100 apartments are taken too (or apartments are sold, apartment_price > 0) the newcomer starts with a phone only.
create or replace function hartna_add_resident(p_username text, p_name text default null, p_joined timestamptz default now())
returns players language plpgsql security definer set search_path = public as $$
declare u text := hartna_norm(p_username); n int; lot int; flat int; r players;
begin
  if u = '' then raise exception 'empty username'; end if;
  select * into r from players where username = u;
  if found then return r; end if;
  perform pg_advisory_xact_lock(42);              -- the same lock as buying and hartna_give_apartments
  select * into r from players where username = u; -- somebody may have added them while we waited
  if found then return r; end if;
  select coalesce(max(number), 0) + 1 into n from players;
  insert into players (username, number, display_name, joined_at, balance_at)
    values (u, n, nullif(trim(p_name), ''), p_joined, p_joined) returning * into r;
  select g into lot from generate_series(1, 100) g where not exists (select 1 from items where plot_index = g) order by g limit 1;
  if lot is not null then
    insert into items (owner, type, plot_index, bought_at) values (u, 'home', lot, p_joined);
  elsif hartna_price('apartment') is null then    -- apartments are still free
    flat := hartna_free_apartment();
    if flat is not null then
      insert into items (owner, type, ref, bought_at) values (u, 'apartment', flat::text, p_joined);
    end if;
  end if;
  return r;
end $$;
revoke all on function hartna_add_resident(text, text, timestamptz) from public, anon, authenticated;

-- yazan_aldish joined after the houses ran out and before this rule
do $$
declare n int;
begin
  perform pg_advisory_xact_lock(42);
  if exists (select 1 from players where username = 'yazan_aldish')
     and not exists (select 1 from items where owner = 'yazan_aldish' and type in ('home', 'house', 'apartment')) then
    n := hartna_free_apartment();
    if n is not null then insert into items (owner, type, ref) values ('yazan_aldish', 'apartment', n::text); end if;
  end if;
end $$;
select owner, type, ref from items where owner = 'yazan_aldish';
