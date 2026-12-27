-- A story mention earns 20, at most once per person per day (Riyadh time). The admin presses the button for it.
create table if not exists story_mentions (
  username text not null references players (username) on update cascade on delete cascade,
  day date not null,
  amount integer not null,
  primary key (username, day)
);
alter table story_mentions enable row level security;
revoke all on story_mentions from anon, authenticated;

create or replace function admin_mention(p_password text, p_username text)
returns json language plpgsql security definer set search_path to 'public' as $$
declare u text := hartna_norm(p_username);
begin
  if not hartna_is_admin(p_password) then raise exception 'not admin'; end if;
  if not exists (select 1 from players where username = u) then raise exception 'no such resident'; end if;
  insert into story_mentions (username, day, amount) values (u, (now() at time zone 'Asia/Riyadh')::date, 20)
    on conflict do nothing;
  if not found then raise exception 'mention already paid today'; end if;
  perform hartna_settle(u);
  update players set balance = balance + 20 where username = u;
  return json_build_object('ok', true);
end $$;
revoke all on function admin_mention(text, text) from public;
grant execute on function admin_mention(text, text) to anon, authenticated;
