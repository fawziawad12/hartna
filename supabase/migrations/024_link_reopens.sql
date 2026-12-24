-- مدينتنا: الرابط اللي عالخاص بيضل يفتح 24 ساعة من أول مرة، لأن الناس بتضغط عليه كمان مرة.
-- People tap the DM link again and were refused. It now keeps working for 24 hours after the first opening (3 days at most).
-- The key behind «افتحها بمتصفح جوالي» gets a row of its own: it used to replace the DM link. That one still works only
-- once, because it stands in the address bar for a moment, where it could be copied.
begin;

alter table login_links add column if not exists kind text not null default 'dm' check (kind in ('dm', 'out'));
alter table login_links drop constraint if exists login_links_pkey;
alter table login_links add constraint login_links_pkey primary key (username, kind);

create or replace function hartna_login_link(p_username text) returns text
language plpgsql security definer set search_path = public as $$
declare u text := hartna_norm(p_username); k text := encode(extensions.gen_random_bytes(16), 'hex');
begin
  if not exists (select 1 from players where username = u) then raise exception 'no such resident: %', u; end if;
  insert into login_links (username, kind, link_hash, expires)
    values (u, 'dm', encode(extensions.digest(k, 'sha256'), 'hex'), now() + interval '3 days')
    on conflict (username, kind) do update set link_hash = excluded.link_hash, created_at = now(), expires = excluded.expires, used_at = null;
  -- after the # so that the key never reaches a web server or its logs
  return 'https://madinatna-city.vercel.app/#in=' || k;
end $$;

create or replace function my_login_key(p_token text) returns text
language plpgsql security definer set search_path = public as $$
declare r players := hartna_me(p_token); k text := encode(extensions.gen_random_bytes(16), 'hex');
begin
  insert into login_links (username, kind, link_hash, expires)
    values (r.username, 'out', encode(extensions.digest(k, 'sha256'), 'hex'), now() + interval '3 days')
    on conflict (username, kind) do update set link_hash = excluded.link_hash, created_at = now(), expires = excluded.expires, used_at = null;
  return k;
end $$;

create or replace function login_link(p_key text) returns json
language plpgsql security definer set search_path = public as $$
declare who text; tok text;
begin
  update login_links set used_at = coalesce(used_at, now())
   where link_hash = encode(extensions.digest(coalesce(p_key, ''), 'sha256'), 'hex') and expires > now()
     and (used_at is null or (kind = 'dm' and used_at > now() - interval '24 hours'))
   returning username into who;
  if who is null then return json_build_object('status', 'expired'); end if;
  tok := encode(extensions.gen_random_bytes(24), 'hex');
  update players set session_hash = encode(extensions.digest(tok, 'sha256'), 'hex'), verified = true where username = who;
  -- their commented code is done too, or the page that waits for it would log this one out
  delete from login_codes where verified and claimed_by = who;
  return json_build_object('status', 'ok', 'token', tok, 'username', who);
end $$;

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
   where not exists (select 1 from login_links l where l.username = w.username and l.kind = 'dm' and l.created_at >= w.at)
   group by 1 order by 2 limit 10
$$;

revoke all on function hartna_login_link(text), hartna_links_due() from public, anon, authenticated;
revoke all on function login_link(text), my_login_key(text) from public;
grant execute on function login_link(text), my_login_key(text) to anon, authenticated;

commit;
notify pgrst, 'reload schema';
