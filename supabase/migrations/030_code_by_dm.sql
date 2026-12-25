-- مدينتنا: كود شخصي عالخاص بدل الرابط: الواحد بيفتح الرابط اللي بالبايو وبيكتب كوده.
-- A personal code by DM instead of a link (FAWZI, 2026-12-25): the person opens the link in our bio and types it.
-- To make one: select hartna_login_code('username');  send it ONLY by DM to that account.
-- It lives like the link did: 3 days, and 24 hours after the first use. A new code or link cancels the old one.
begin;

-- wrong codes, so that nobody can try them all
create table if not exists login_tries (ip text, at timestamptz not null default now());
alter table login_tries enable row level security;
revoke all on login_tries from public, anon, authenticated;

create or replace function hartna_login_code(p_username text) returns text
language plpgsql security definer set search_path = public as $$
declare u text := hartna_norm(p_username); b bytea; c text; h text;
begin
  if not exists (select 1 from players where username = u) then raise exception 'no such resident: %', u; end if;
  loop
    b := extensions.gen_random_bytes(6);
    c := lpad(((get_byte(b,0)::bigint << 40 | get_byte(b,1)::bigint << 32 | get_byte(b,2)::bigint << 24
             | get_byte(b,3)::bigint << 16 | get_byte(b,4)::bigint << 8 | get_byte(b,5)::bigint) % 100000000)::text, 8, '0');
    h := encode(extensions.digest('code:' || c, 'sha256'), 'hex');
    exit when not exists (select 1 from login_links where link_hash = h);
  end loop;
  insert into login_links (username, kind, link_hash, expires) values (u, 'dm', h, now() + interval '3 days')
    on conflict (username, kind) do update set link_hash = excluded.link_hash, created_at = now(), expires = excluded.expires, used_at = null;
  return left(c, 4) || ' ' || right(c, 4);
end $$;

-- what a link and a code have in common: open the row with this hash, or say it is over
create or replace function hartna_open_login(p_hash text) returns json
language plpgsql security definer set search_path = public as $$
declare who text; tok text;
begin
  update login_links set used_at = coalesce(used_at, now())
   where link_hash = p_hash and expires > now()
     and (used_at is null or (kind = 'dm' and used_at > now() - interval '24 hours'))
   returning username into who;
  if who is null then return json_build_object('status', 'expired'); end if;
  tok := encode(extensions.gen_random_bytes(24), 'hex');
  update players set session_hash = encode(extensions.digest(tok, 'sha256'), 'hex'), verified = true where username = who;
  -- their commented code is done too, or the page that waits for it would log this one out
  delete from login_codes where verified and claimed_by = who;
  return json_build_object('status', 'ok', 'token', tok, 'username', who);
end $$;

create or replace function login_link(p_key text) returns json
language plpgsql security definer set search_path = public as $$
begin
  -- only real link keys: a short code must go through login_code, which counts the wrong tries
  if p_key is null or p_key !~ '^[0-9a-f]{32}$' then return json_build_object('status', 'expired'); end if;
  return hartna_open_login(encode(extensions.digest(p_key, 'sha256'), 'hex'));
end $$;

create or replace function login_code(p_code text) returns json
language plpgsql security definer set search_path = public as $$
declare
  c text := regexp_replace(translate(coalesce(p_code, ''), '٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹', '01234567890123456789'), '[^0-9]', '', 'g');
  who_ip text := md5(nullif(current_setting('request.headers', true), '')::json ->> 'cf-connecting-ip');
  r json;
begin
  if length(c) <> 8 then return json_build_object('status', 'bad'); end if;
  perform pg_advisory_xact_lock(hashtext('login_code')); -- one at a time, or parallel tries would not see each other
  delete from login_tries where at < now() - interval '15 minutes';
  if (select count(*) from login_tries where ip = who_ip) >= 10 or (select count(*) from login_tries) >= 100 then
    return json_build_object('status', 'locked');
  end if;
  r := hartna_open_login(encode(extensions.digest('code:' || c, 'sha256'), 'hex'));
  if r ->> 'status' <> 'ok' then insert into login_tries (ip) values (who_ip); end if;
  return r;
end $$;

revoke all on function hartna_login_code(text), hartna_open_login(text) from public, anon, authenticated;
revoke all on function login_link(text), login_code(text) from public;
grant execute on function login_link(text), login_code(text) to anon, authenticated;

commit;
notify pgrst, 'reload schema';
