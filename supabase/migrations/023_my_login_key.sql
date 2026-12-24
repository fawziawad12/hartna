-- مدينتنا: «افتحها بمتصفح جوالي» من جوّا الحساب.
-- A one-time key for the person who is logged in, so that they can carry on in their phone's own browser (see 019_login_link.sql).
begin;

create or replace function my_login_key(p_token text) returns text
language plpgsql security definer set search_path = public as $$
declare r players := hartna_me(p_token);
begin
  return split_part(hartna_login_link(r.username), '#in=', 2);
end $$;

revoke all on function my_login_key(text) from public;
grant execute on function my_login_key(text) to anon, authenticated;

commit;
notify pgrst, 'reload schema';
