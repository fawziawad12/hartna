-- wih_15 and mohammed_al.jajeh commented before four people who got the last houses (sync order bug, fixed in 013).
-- All 100 houses are taken, so each gets a free apartment, only if FAWZI agrees. Safe to run twice.
do $$
declare u text; n int;
begin
  perform pg_advisory_xact_lock(42);
  foreach u in array array['wih_15', 'mohammed_al.jajeh'] loop
    if exists (select 1 from players where username = u)
       and not exists (select 1 from items where owner = u and type in ('home', 'house', 'apartment')) then
      n := hartna_free_apartment();
      if n is not null then insert into items (owner, type, ref) values (u, 'apartment', n::text); end if;
    end if;
  end loop;
end $$;
select owner, type, ref from items where owner in ('wih_15', 'mohammed_al.jajeh');
