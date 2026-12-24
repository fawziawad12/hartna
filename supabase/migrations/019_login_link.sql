-- مدينتنا: رابط دخول شخصي بنبعثه عالخاص للي علّق الكود، بيفتح حسابه من أي متصفح.
-- People get their code inside Instagram's own browser and lose that page when they go to comment it.
-- The code is public, so it still works only in the browser that asked for it (017). The link is the other way in:
-- random, made only here in the database, sent only by DM to the account it opens, works once, for 3 days.
-- To make one: select hartna_login_link('username');   who is waiting for one: select * from hartna_links_due();
begin;

create table if not exists login_links (
  username   text primary key references players(username) on delete cascade, -- one live link each: a new one cancels the old
  link_hash  text not null unique,
  created_at timestamptz not null default now(),
  expires    timestamptz not null,
  used_at    timestamptz
);
alter table login_links enable row level security;
revoke all on login_links from public, anon, authenticated;

create or replace function hartna_login_link(p_username text) returns text
language plpgsql security definer set search_path = public as $$
declare u text := hartna_norm(p_username); k text := encode(extensions.gen_random_bytes(16), 'hex');
begin
  if not exists (select 1 from players where username = u) then raise exception 'no such resident: %', u; end if;
  insert into login_links (username, link_hash, expires)
    values (u, encode(extensions.digest(k, 'sha256'), 'hex'), now() + interval '3 days')
    on conflict (username) do update set link_hash = excluded.link_hash, created_at = now(), expires = excluded.expires, used_at = null;
  -- after the # so that the key never reaches a web server or its logs
  return 'https://madinatna-city.vercel.app/#in=' || k;
end $$;

-- people whose code was commented but not finished, and who got no link since they asked for it
create or replace function hartna_links_due() returns table (username text, asked_at timestamptz)
language sql stable security definer set search_path = public as $$
  select c.claimed_by, max(c.expires) - interval '3 days'
    from login_codes c
   where c.verified and c.claimed_by is not null and c.expires > now()
     and not exists (select 1 from login_links l where l.username = c.claimed_by and l.created_at > c.expires - interval '3 days')
   group by 1 order by 2
$$;

create or replace function login_link(p_key text) returns json
language plpgsql security definer set search_path = public as $$
declare who text; tok text;
begin
  update login_links set used_at = now()
   where link_hash = encode(extensions.digest(coalesce(p_key, ''), 'sha256'), 'hex') and used_at is null and expires > now()
   returning username into who;
  if who is null then return json_build_object('status', 'expired'); end if;
  tok := encode(extensions.gen_random_bytes(24), 'hex');
  update players set session_hash = encode(extensions.digest(tok, 'sha256'), 'hex'), verified = true where username = who;
  -- their commented code is done too, or the page that waits for it would log this one out
  delete from login_codes where verified and claimed_by = who;
  return json_build_object('status', 'ok', 'token', tok, 'username', who);
end $$;

revoke all on function hartna_login_link(text), hartna_links_due() from public, anon, authenticated;
revoke all on function login_link(text) from public;
grant execute on function login_link(text) to anon, authenticated;

commit;
notify pgrst, 'reload schema';
