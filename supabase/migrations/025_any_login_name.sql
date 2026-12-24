-- مدينتنا: خانة الإيميل بتقبل أي إشي: إيميل، اسم، أو أي كلمة، وبيدخل فيها صاحبها مع كلمة السر.
-- What people write next to their password is a second name to log in with, not a checked email (player_emails.email keeps it).
-- It can never lead into somebody else's account:
--   * a resident's Instagram name always means that resident, also when somebody took the same word before they joined
--   * nobody can take another resident's name, or a word that another account already uses
begin;

-- the same word, however a phone keyboard writes it: no invisible marks, single spaces, small letters, no @ in front
create or replace function hartna_login_name(p text) returns text
language sql immutable set search_path = public as $$
  select hartna_norm(regexp_replace(regexp_replace(normalize(coalesce(p, ''), NFKC),
    '[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]', '', 'g'), '\s+', ' ', 'g'))
$$;

-- p_email: null = leave it, '' = remove it. p_password: null or '' = leave it.
create or replace function set_login(p_token text, p_email text, p_password text) returns json
language plpgsql security definer set search_path = public as $$
declare r players := hartna_me(p_token); m text := hartna_login_name(p_email);
begin
  if coalesce(p_password, '') = '' then
    if r.pw_hash is null then raise exception 'password too short'; end if;
  else
    perform set_password(p_token, p_password);
  end if;
  if p_email is not null then
    if m = '' or m = r.username then -- their own name works anyway
      delete from player_emails where username = r.username;
    else
      if length(m) > 254 then raise exception 'name too long'; end if;
      if exists (select 1 from players where username = m) then raise exception 'email taken'; end if;
      begin
        insert into player_emails (username, email) values (r.username, m)
          on conflict (username) do update set email = excluded.email;
      exception when unique_violation then raise exception 'email taken';
      end;
    end if;
  end if;
  return my_profile(p_token);
end $$;

-- same as 020, and p_username may be whatever they chose; a resident's own name comes first
create or replace function login_password(p_username text, p_password text) returns json
language plpgsql security definer set search_path = public as $$
declare u text := hartna_login_name(p_username); r players; tok text;
begin
  if not exists (select 1 from players where username = u) then
    select e.username into u from player_emails e where e.email = u;
  end if;
  select * into r from players where username = u;
  if not found or r.pw_hash is null then return json_build_object('status', 'wrong'); end if;
  if r.pw_locked_until > now() then return json_build_object('status', 'locked'); end if;
  if r.pw_hash <> extensions.crypt(coalesce(p_password, ''), r.pw_hash) then
    -- (returned, not raised, so the failure count is kept) 5 wrong tries lock it for 15 minutes
    update players set
      pw_locked_until = case when pw_fails + 1 >= 5 then now() + interval '15 minutes' end,
      pw_fails = case when pw_fails + 1 >= 5 then 0 else pw_fails + 1 end
     where username = u;
    return json_build_object('status', 'wrong');
  end if;
  tok := encode(extensions.gen_random_bytes(24), 'hex');
  update players set session_hash = encode(extensions.digest(tok, 'sha256'), 'hex'), pw_fails = 0 where username = u;
  return json_build_object('status', 'ok', 'token', tok, 'username', u);
end $$;

revoke all on function hartna_login_name(text) from public, anon, authenticated;
revoke all on function set_login(text, text, text), login_password(text, text) from public;
grant execute on function set_login(text, text, text), login_password(text, text) to anon, authenticated;

commit;
notify pgrst, 'reload schema';
