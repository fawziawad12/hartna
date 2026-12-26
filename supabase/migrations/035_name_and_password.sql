-- مدينتنا: الدخول باسم الإنستغرام وكلمة سر بس. الكود صار بس لـ«نسيت كلمة السر» و«أثبت حسابي».
-- Login by Instagram name + password only (FAWZI, 2026-12-26). The first time, the password they choose becomes theirs, at once.
-- A code (select hartna_login_code('username'), sent ONLY by DM to that account) is for a forgotten password, and for proving who you are.
-- What protects people, now that nobody has to prove a name first:
--   * an account that somebody has already got into can't be taken by typing its name: password, or a code by DM
--   * whoever proves an account by DM gets it back: the password and the open page of the one who took the name stop working
-- Money, houses, items and existing passwords are not touched. Safe to run twice.
begin;

-- when the owner of the Instagram account showed that it is theirs (code or link by DM, or a commented code)
do $$ begin
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'players' and column_name = 'proved_at') then
    alter table players add column proved_at timestamptz;
    update players set proved_at = now() where verified; -- until today a code was the only way in
  end if;
end $$;

-- how often one address took a name, so that nobody can take the whole city or fill it with invented names
create table if not exists new_logins (ip text, created boolean not null, at timestamptz not null default now());
alter table new_logins enable row level security;
revoke all on new_logins from public, anon, authenticated;

-- the DM proved it: whoever took the name before is out
create or replace function hartna_prove(p_username text) returns void
language plpgsql security definer set search_path = public as $$
begin
  update players set pw_hash = null, pw_fails = 0, pw_locked_until = null, session_hash = null, proved_at = now()
   where username = p_username and proved_at is null;
  if found then
    delete from player_emails where username = p_username;
    delete from login_links where username = p_username and kind <> 'dm';
  end if;
end $$;

-- same as 030, plus the proof
create or replace function hartna_open_login(p_hash text) returns json
language plpgsql security definer set search_path = public as $$
declare who text; how text; tok text;
begin
  update login_links set used_at = coalesce(used_at, now())
   where link_hash = p_hash and expires > now()
     and (used_at is null or (kind = 'dm' and used_at > now() - interval '24 hours'))
   returning username, kind into who, how;
  if who is null then return json_build_object('status', 'expired'); end if;
  if how = 'dm' then perform hartna_prove(who); end if;
  tok := encode(extensions.gen_random_bytes(24), 'hex');
  update players set session_hash = encode(extensions.digest(tok, 'sha256'), 'hex'), verified = true where username = who;
  -- their commented code is done too, or the page that waits for it would log this one out
  delete from login_codes where verified and claimed_by = who;
  return json_build_object('status', 'ok', 'token', tok, 'username', who);
end $$;

-- same as 017, plus the proof. For the pages that still wait for a code from the old login (3 days at most)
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
  perform hartna_prove(who);
  tok := encode(extensions.gen_random_bytes(24), 'hex');
  update players set session_hash = encode(extensions.digest(tok, 'sha256'), 'hex'), verified = true where username = who;
  delete from login_codes where code = lc.code;
  return json_build_object('status', 'ok', 'token', tok, 'username', who);
end $$;

-- The one button of the login page. p_new: they saw their name once more and typed the password twice.
-- status: ok | wrong | locked | code (got in before without choosing a password: only a code opens it) | new (ask them to confirm)
--       | bad_name | short | busy
create or replace function login_name(p_username text, p_password text, p_new boolean default false) returns json
language plpgsql security definer set search_path = public as $$
declare
  u text := hartna_login_name(p_username);
  digits text := regexp_replace(translate(coalesce(p_password, ''), '٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹', '01234567890123456789'), '[\s-]', '', 'g');
  who_ip text := coalesce(md5(nullif(current_setting('request.headers', true), '')::json ->> 'cf-connecting-ip'), '-');
  r players; known boolean; code json; tok text;
begin
  if not exists (select 1 from players where username = u) then
    u := coalesce((select e.username from player_emails e where e.email = u), u);
  end if;
  select * into r from players where username = u for update;
  known := found;
  -- many people type the code we sent them as their password: it opens the account all the same (login_code counts the wrong tries)
  if digits ~ '^[0-9]{8}$' and exists (select 1 from login_links where username = u and kind = 'dm' and expires > now())
     and (r.pw_hash is null or r.pw_hash <> extensions.crypt(p_password, r.pw_hash)) then
    code := login_code(digits);
    if code ->> 'status' in ('ok', 'locked') then return code; end if;
  end if;
  if r.pw_hash is not null then return login_password(u, p_password); end if;
  if r.verified then return json_build_object('status', 'code', 'username', u); end if;
  if u !~ '^[a-z0-9._]{1,30}$' or u = (select value from settings where key = 'instagram') then
    return json_build_object('status', 'bad_name');
  end if;
  if length(coalesce(p_password, '')) < 6 then return json_build_object('status', 'short', 'username', u, 'known', known); end if;
  if not p_new then return json_build_object('status', 'new', 'username', u, 'known', known); end if;

  perform pg_advisory_xact_lock(hashtext('login_name')); -- one at a time, or parallel tries would not see each other
  delete from new_logins where at < now() - interval '1 hour';
  -- phones on one mobile network share an address, so not too few
  if (select count(*) from new_logins where ip = who_ip) >= 15 or (not known and (select count(*) from new_logins where created) >= 100) then
    return json_build_object('status', 'busy');
  end if;
  if not known then perform hartna_add_resident(u); end if;
  tok := encode(extensions.gen_random_bytes(24), 'hex');
  update players set verified = true, pw_hash = extensions.crypt(p_password, extensions.gen_salt('bf')), pw_fails = 0, pw_locked_until = null,
      session_hash = encode(extensions.digest(tok, 'sha256'), 'hex')
   where username = u and pw_hash is null and not verified; -- somebody may have been faster with the same new name
  if not found then return json_build_object('status', 'wrong'); end if;
  insert into new_logins (ip, created) values (who_ip, not known);
  return json_build_object('status', 'ok', 'token', tok, 'username', u);
end $$;

-- «أثبت حسابي»: already in, and shows with the code from our DM that the Instagram account is theirs. Password and page stay.
create or replace function prove_me(p_token text, p_code text) returns json
language plpgsql security definer set search_path = public as $$
declare
  r players := hartna_me(p_token);
  c text := regexp_replace(translate(coalesce(p_code, ''), '٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹', '01234567890123456789'), '[^0-9]', '', 'g');
  who_ip text := md5(nullif(current_setting('request.headers', true), '')::json ->> 'cf-connecting-ip');
begin
  perform pg_advisory_xact_lock(hashtext('login_code')); -- shares the count of wrong tries with login_code
  delete from login_tries where at < now() - interval '15 minutes';
  if (select count(*) from login_tries where ip = who_ip) >= 10 or (select count(*) from login_tries) >= 100 then
    return json_build_object('status', 'locked');
  end if;
  update login_links set used_at = coalesce(used_at, now())
   where username = r.username and kind = 'dm' and expires > now()
     and (used_at is null or used_at > now() - interval '24 hours')
     and link_hash = encode(extensions.digest('code:' || c, 'sha256'), 'hex');
  if not found then
    insert into login_tries (ip) values (who_ip);
    return json_build_object('status', 'wrong');
  end if;
  update players set proved_at = coalesce(proved_at, now()) where username = r.username;
  return json_build_object('status', 'ok');
end $$;

-- same as before, plus: is the account proved
create or replace function my_profile(p_token text) returns json
language plpgsql stable security definer set search_path = public as $$
declare r players := hartna_me(p_token);
begin
  return json_build_object('username', r.username, 'name', r.display_name, 'age', r.age, 'outfit', r.outfit, 'character', r.character,
    'number', r.number, 'balance', round(hartna_balance(r), 2), 'income', hartna_income(r.username), 'workUntil', r.work_until,
    'hasPassword', r.pw_hash is not null, 'proved', r.proved_at is not null,
    'email', (select e.email from player_emails e where e.username = r.username),
    'assets', coalesce((select json_agg(json_build_object('id', i.id, 'type', i.type, 'ref', i.ref,
               'plotIndex', i.plot_index, 'forSale', i.for_sale, 'forSaleTo', i.for_sale_to) order by i.id)
               from items i where i.owner = r.username), '[]'::json));
end $$;

revoke all on function hartna_prove(text), hartna_open_login(text) from public, anon, authenticated;
revoke all on function login_name(text, text, boolean), prove_me(text, text) from public;
grant execute on function login_name(text, text, boolean), prove_me(text, text) to anon, authenticated;

commit;
notify pgrst, 'reload schema';
