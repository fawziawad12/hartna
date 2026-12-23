-- مدينتنا: الدخول بالكود بيكمل بس من المتصفح اللي طلب الكود.
-- The code itself is public (people post it in a comment), so it can't be the only proof.
-- request_code now also returns a secret that only the asking browser keeps; check_code needs both.
-- Every request gets its own code, so nobody else can read or cancel yours by typing your name.
begin;

delete from login_codes where expires <= now();
alter table login_codes add column if not exists secret_hash text;
-- null = a code given before this change: the page that remembers it can still finish until it expires (3 days at most)
alter table login_codes drop constraint if exists login_codes_pkey;
alter table login_codes add constraint login_codes_pkey primary key (code);

create or replace function request_code(p_username text) returns json
language plpgsql security definer set search_path = public as $$
declare u text := hartna_norm(p_username); c text; s text := encode(extensions.gen_random_bytes(24), 'hex');
begin
  if u !~ '^[a-z0-9._]{1,30}$' then raise exception 'bad username'; end if;
  delete from login_codes where expires <= now();
  loop
    c := 'HRT-' || lpad((floor(random() * 1000000))::int::text, 6, '0');
    insert into login_codes (username, code, expires, secret_hash)
      values (u, c, now() + interval '3 days', encode(extensions.digest(s, 'sha256'), 'hex'))
      on conflict (code) do nothing;
    exit when found;
  end loop;
  return json_build_object('code', c, 'secret', s, 'expires', now() + interval '3 days');
end $$;

create or replace function check_code(p_username text, p_code text, p_secret text) returns json
language plpgsql security definer set search_path = public as $$
declare lc login_codes; who text; tok text;
begin
  select * into lc from login_codes
   where code = upper(trim(p_code)) and expires > now()
     and secret_hash = encode(extensions.digest(coalesce(p_secret, ''), 'sha256'), 'hex');
  if not found then return json_build_object('status', 'expired'); end if;
  if not lc.verified then return json_build_object('status', 'waiting'); end if;
  who := coalesce(lc.claimed_by, lc.username);
  perform hartna_add_resident(who);
  tok := encode(extensions.gen_random_bytes(24), 'hex');
  update players set session_hash = encode(extensions.digest(tok, 'sha256'), 'hex'), verified = true where username = who;
  delete from login_codes where code = lc.code;
  return json_build_object('status', 'ok', 'token', tok, 'username', who);
end $$;

-- codes from before this change (no secret). After 2026-12-27 none is left and this always says expired.
create or replace function check_code(p_username text, p_code text) returns json
language plpgsql security definer set search_path = public as $$
declare u text := hartna_norm(p_username); lc login_codes; who text; tok text;
begin
  select * into lc from login_codes
   where (username = u or claimed_by = u) and code = upper(trim(p_code)) and expires > now() and secret_hash is null;
  if not found then return json_build_object('status', 'expired'); end if;
  if not lc.verified then return json_build_object('status', 'waiting'); end if;
  who := coalesce(lc.claimed_by, lc.username);
  perform hartna_add_resident(who);
  tok := encode(extensions.gen_random_bytes(24), 'hex');
  update players set session_hash = encode(extensions.digest(tok, 'sha256'), 'hex'), verified = true where username = who;
  delete from login_codes where code = lc.code;
  return json_build_object('status', 'ok', 'token', tok, 'username', who);
end $$;

-- same as 010, except that the first person to comment a code keeps it (a copied code changes nothing)
create or replace function hartna_ingest_comment(p_id text, p_username text, p_media text, p_text text, p_time timestamptz)
returns void language plpgsql security definer set search_path = public as $$
declare u text := hartna_norm(p_username); today int;
begin
  if u = '' or exists (select 1 from comments where id = p_id) then return; end if;
  if u = (select value from settings where key = 'instagram') then return; end if; -- the account itself
  insert into comments (id, username, media_id, text, created_at) values (p_id, u, p_media, p_text, p_time);
  perform hartna_add_resident(u, null, coalesce(p_time, now()));
  update login_codes set verified = true, claimed_by = u
   where expires > now() and not verified and upper(coalesce(p_text, '')) ~ (code || '([^0-9]|$)');
  select count(*) into today from comments where username = u and rewarded and created_at > now() - interval '1 day';
  if today < 5 then
    perform hartna_settle(u);
    update players set balance = balance + 5, comments = comments + 1 where username = u;
    update comments set rewarded = true where id = p_id;
  end if;
end $$;

revoke all on function hartna_ingest_comment(text, text, text, text, timestamptz) from public, anon, authenticated;
revoke all on function request_code(text), check_code(text, text), check_code(text, text, text) from public;
grant execute on function request_code(text), check_code(text, text), check_code(text, text, text) to anon, authenticated;

commit;
notify pgrst, 'reload schema';
