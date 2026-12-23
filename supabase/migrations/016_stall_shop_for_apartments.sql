-- FAWZI, 2026-12-23: people who live in an apartment can buy a stall and a shop too (they stand in the souq by the mall).
-- Run together with the site update, after FAWZI approves the preview. Same buy() as 012 except for the house check.
create or replace function buy(p_token text, p_type text, p_ref text default null) returns json
language plpgsql security definer set search_path = public as $$
declare r players := hartna_me(p_token); price int := hartna_price(p_type, p_ref); b numeric; lot int;
begin
  if price is null then raise exception 'unknown item'; end if;
  if p_type = 'mallshop' and (p_ref is null or p_ref !~ '^([1-9]|1[0-5])$') then raise exception 'unknown item'; end if;
  if p_type = 'outfit' and exists (select 1 from items where owner = r.username and type = 'outfit' and ref = p_ref) then
    raise exception 'already owned';
  end if;
  if p_type = 'floor' and not exists (select 1 from items where owner = r.username and type in ('home', 'house')) then
    raise exception 'you need a house first';
  end if;
  if p_type in ('stall', 'shop') and not exists (select 1 from items where owner = r.username and type in ('home', 'house', 'apartment')) then
    raise exception 'you need a home first';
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

select position('you need a home first' in pg_get_functiondef('buy(text,text,text)'::regprocedure)) > 0 as live;
