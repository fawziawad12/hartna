-- مدينتنا: بعد أول دخول، كل واحد بيحط إيميله (اختياري) وكلمة سر خاصة فيه، وبيدخل بالاسم أو بالإيميل.
-- Emails are private: they live in their own table, which no public function reads. Only my_profile returns one, to its owner.
-- They are not checked by mail, so an email is only another name to log in with; it never opens an account by itself.
-- (Whether the site insists on an email is EMAIL_REQUIRED in src/config.js.)
begin;

create table if not exists player_emails (
  username text primary key references players(username) on delete cascade,
  email    text not null unique
);
alter table player_emails enable row level security;
revoke all on player_emails from public, anon, authenticated;

create or replace function my_profile(p_token text) returns json
language plpgsql stable security definer set search_path = public as $$
declare r players := hartna_me(p_token);
begin
  return json_build_object('username', r.username, 'name', r.display_name, 'age', r.age, 'outfit', r.outfit,
    'number', r.number, 'balance', round(hartna_balance(r), 2), 'income', hartna_income(r.username),
    'hasPassword', r.pw_hash is not null,
    'email', (select e.email from player_emails e where e.username = r.username),
    'assets', coalesce((select json_agg(json_build_object('id', i.id, 'type', i.type, 'ref', i.ref,
               'plotIndex', i.plot_index, 'forSale', i.for_sale, 'forSaleTo', i.for_sale_to) order by i.id)
               from items i where i.owner = r.username), '[]'::json));
end $$;

-- p_email: null = leave it, '' = remove it. p_password: null or '' = leave it.
create or replace function set_login(p_token text, p_email text, p_password text) returns json
language plpgsql security definer set search_path = public as $$
declare r players := hartna_me(p_token); m text := lower(trim(p_email));
begin
  if coalesce(p_password, '') = '' then
    if r.pw_hash is null then raise exception 'password too short'; end if;
  else
    perform set_password(p_token, p_password);
  end if;
  if m = '' then
    delete from player_emails where username = r.username;
  elsif m is not null then
    if length(m) > 254 or m !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:].]{2,}$' then raise exception 'bad email'; end if;
    begin
      insert into player_emails (username, email) values (r.username, m)
        on conflict (username) do update set email = excluded.email;
    exception when unique_violation then raise exception 'email taken';
    end;
  end if;
  return my_profile(p_token);
end $$;

-- same as 006, and p_username may also be the email
create or replace function login_password(p_username text, p_password text) returns json
language plpgsql security definer set search_path = public as $$
declare u text := hartna_norm(p_username); r players; tok text;
begin
  if position('@' in u) > 0 then select e.username into u from player_emails e where e.email = u; end if;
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

revoke all on function set_login(text, text, text), login_password(text, text), my_profile(text) from public;
grant execute on function set_login(text, text, text), login_password(text, text), my_profile(text) to anon, authenticated;

commit;
notify pgrst, 'reload schema';
