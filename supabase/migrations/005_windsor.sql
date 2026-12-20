-- مدينتنا: تعليقات إنستغرام عن طريق Windsor.ai (بدون فيسبوك ولا توكن)
-- Windsor.ai (already connected to @madinatna.city) copies the comments into the table
-- windsor.ig_comments every 15 minutes. Every minute we read that table and every new
-- comment goes through hartna_ingest_comment (new commenters join the city, codes log in, +50).
--
-- Run this whole file once in Supabase → SQL Editor, AFTER replacing CHOOSE_A_PASSWORD
-- (two places below) with a long password you make up. Then put the same password in Windsor.

-- a small login just for Windsor: it can only write inside the "windsor" schema
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'windsor') then
    create role windsor login password 'CHOOSE_A_PASSWORD';
  else
    alter role windsor login password 'CHOOSE_A_PASSWORD';
  end if;
end $$;
-- let our functions (owned by postgres) read the tables Windsor makes
do $$ begin
  begin execute format('grant windsor to %I with inherit true, set true', current_user);
  exception when others then
    begin execute format('grant windsor to %I', current_user); exception when others then null; end;
  end;
end $$;
create schema if not exists windsor;
grant usage, create on schema windsor to windsor;
revoke all on schema public from windsor;
do $$ begin
  begin execute format('alter default privileges for role windsor in schema windsor grant select on tables to %I', current_user); exception when others then null; end;
end $$;

-- read whatever columns Windsor created (names may vary a little), as json
create or replace function hartna_sync_windsor() returns void
language plpgsql security definer set search_path = public as $$
declare r jsonb; tbl regclass := to_regclass('windsor.ig_comments');
begin
  if tbl is null then return; end if;
  for r in execute format('select to_jsonb(t) from %s t', tbl) loop
    begin
      if coalesce(r->>'comment_id', '') <> '' and coalesce(r->>'comment_username', '') <> '' then
        perform hartna_ingest_comment(r->>'comment_id', r->>'comment_username', r->>'media_id',
                                      r->>'comment_text', (r->>'comment_timestamp')::timestamptz);
      end if;
    exception when others then
      insert into settings values ('ig_last_error', now() || ' windsor: ' || sqlerrm)
        on conflict (key) do update set value = excluded.value;
    end;
  end loop;
  insert into settings values ('ig_last_sync', now()::text) on conflict (key) do update set value = excluded.value;
end $$;
revoke all on function hartna_sync_windsor() from public, anon, authenticated;

-- the account itself, so its own replies don't make it a resident
insert into settings values ('instagram', 'madinatna.city') on conflict (key) do update set value = excluded.value;

-- every minute; stop the old Graph API polling (it has no token anyway)
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('hartna-windsor', '* * * * *', 'select hartna_sync_windsor()');
    begin perform cron.unschedule('hartna-poll');    exception when others then null; end;
    begin perform cron.unschedule('hartna-process'); exception when others then null; end;
    begin perform cron.unschedule('hartna-refresh'); exception when others then null; end;
  end if;
end $$;
