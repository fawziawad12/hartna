-- مدينتنا: الكود بيشتغل حتى لو الواحد غلط باسمه بالموقع.
-- The comment proves who owns the Instagram account, so the code logs in the COMMENTER,
-- whatever name was typed on the site (people typed "safe_200_8" for safe200_8, etc).
alter table login_codes add column if not exists claimed_by text;

create or replace function hartna_ingest_comment(p_id text, p_username text, p_media text, p_text text, p_time timestamptz)
returns void language plpgsql security definer set search_path = public as $$
declare u text := hartna_norm(p_username); today int;
begin
  if u = '' or exists (select 1 from comments where id = p_id) then return; end if;
  if u = (select value from settings where key = 'instagram') then return; end if; -- the account itself
  insert into comments (id, username, media_id, text, created_at) values (p_id, u, p_media, p_text, p_time);
  perform hartna_add_resident(u, null, coalesce(p_time, now()));
  update login_codes set verified = true, claimed_by = u
   where expires > now() and position(code in upper(coalesce(p_text, ''))) > 0;
  select count(*) into today from comments where username = u and rewarded and created_at > now() - interval '1 day';
  if today < 10 then
    perform hartna_settle(u);
    update players set balance = balance + 5, comments = comments + 1 where username = u;
    update comments set rewarded = true where id = p_id;
  end if;
end $$;

create or replace function check_code(p_username text, p_code text) returns json
language plpgsql security definer set search_path = public as $$
declare u text := hartna_norm(p_username); lc login_codes; who text; tok text;
begin
  select * into lc from login_codes
   where (username = u or claimed_by = u) and code = upper(trim(p_code)) and expires > now() limit 1;
  if not found then return json_build_object('status', 'expired'); end if;
  if not lc.verified then return json_build_object('status', 'waiting'); end if;
  who := coalesce(lc.claimed_by, lc.username);
  perform hartna_add_resident(who);
  tok := encode(extensions.gen_random_bytes(24), 'hex');
  update players set session_hash = encode(extensions.digest(tok, 'sha256'), 'hex'), verified = true where username = who;
  delete from login_codes where username = lc.username;
  return json_build_object('status', 'ok', 'token', tok, 'username', who);
end $$;

revoke all on function hartna_ingest_comment(text, text, text, text, timestamptz) from public, anon, authenticated;
grant execute on function check_code(text, text) to anon, authenticated;

-- the two codes that came in under a different spelling (2026-12-21)
update login_codes set verified = true, claimed_by = 'safe200_8' where code = 'HRT-5227' and expires > now();
update login_codes set verified = true, claimed_by = 'hamadi_kentache' where code = 'HRT-6231' and expires > now();
