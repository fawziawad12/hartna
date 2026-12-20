-- مدينتنا: كود الدخول صالح 3 أيام (التعليقات بتوصل مرة باليوم)، وطلبه مرة ثانية بيرجّع نفس الكود
create or replace function request_code(p_username text) returns json
language plpgsql security definer set search_path = public as $$
declare u text := hartna_norm(p_username); lc login_codes; c text;
begin
  if u !~ '^[a-z0-9._]{1,30}$' then raise exception 'bad username'; end if;
  -- comments reach us about once a day, so a code lives 3 days and asking again gives the same code
  select * into lc from login_codes where username = u and expires > now();
  if found then return json_build_object('code', lc.code, 'expires', lc.expires); end if;
  c := 'HRT-' || lpad((floor(random() * 10000))::int::text, 4, '0');
  insert into login_codes (username, code, expires) values (u, c, now() + interval '3 days')
    on conflict (username) do update set code = excluded.code, expires = excluded.expires, verified = false;
  return json_build_object('code', c, 'expires', now() + interval '3 days');
end $$;

revoke all on function request_code(text) from public;
grant execute on function request_code(text) to anon, authenticated;

-- ---------- password: after the first login by comment, a player can set a password ----------
-- so next time (or on another phone) they log in with username + password, no comment needed.
alter table players add column if not exists pw_hash text;
alter table players add column if not exists pw_fails int not null default 0;
alter table players add column if not exists pw_locked_until timestamptz;

create or replace function set_password(p_token text, p_password text) returns json
language plpgsql security definer set search_path = public as $$
declare r players := hartna_me(p_token);
begin
  if length(coalesce(p_password, '')) < 6 then raise exception 'password too short'; end if;
  update players set pw_hash = extensions.crypt(p_password, extensions.gen_salt('bf')), pw_fails = 0, pw_locked_until = null
   where username = r.username;
  return my_profile(p_token);
end $$;

create or replace function login_password(p_username text, p_password text) returns json
language plpgsql security definer set search_path = public as $$
declare u text := hartna_norm(p_username); r players; tok text;
begin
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

-- my_profile also says whether a password is set
create or replace function my_profile(p_token text) returns json
language plpgsql stable security definer set search_path = public as $$
declare r players := hartna_me(p_token);
begin
  return json_build_object('username', r.username, 'name', r.display_name, 'age', r.age, 'outfit', r.outfit,
    'number', r.number, 'balance', round(hartna_balance(r), 2), 'income', hartna_income(r.username),
    'hasPassword', r.pw_hash is not null,
    'assets', coalesce((select json_agg(json_build_object('id', i.id, 'type', i.type, 'ref', i.ref,
               'plotIndex', i.plot_index, 'forSale', i.for_sale) order by i.id) from items i where i.owner = r.username), '[]'::json));
end $$;

revoke all on function set_password(text, text), login_password(text, text) from public;
grant execute on function set_password(text, text), login_password(text, text), my_profile(text) to anon, authenticated;
