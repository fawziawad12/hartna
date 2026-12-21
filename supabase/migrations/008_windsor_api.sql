-- مدينتنا: التعليقات من Windsor API مباشرة كل 15 دقيقة (تصدير Windsor اليومي بيوصل فاضي)
-- Run once in Supabase → SQL Editor, then set your Windsor API key (last lines).

create or replace function hartna_poll_windsor() returns void
language plpgsql security definer set search_path = public as $$
declare v text := (select value from settings where key = 'windsor_api_key'); k text; rid bigint;
begin
  -- accepts the bare key or the whole Windsor URL that contains api_key=...
  k := coalesce(substring(v from 'api_key=([^&]+)'), trim(v));
  if k is null or k = '' then return; end if;
  select net.http_get('https://connectors.windsor.ai/instagram?date_preset=last_7dT'
    || '&fields=comment_id,comment_text,comment_timestamp,comment_username,media_id'
    || '&select_accounts=17841449489557973&api_key=' || k, timeout_milliseconds := 30000) into rid;
  insert into ig_requests (request_id, kind) values (rid, 'windsor');
end $$;

create or replace function hartna_process_instagram() returns void
language plpgsql security definer set search_path = public as $$
declare q record; body json; c json;
begin
  for q in select r.request_id, r.kind, r.media_id, h.status_code, h.content
             from ig_requests r join net._http_response h on h.id = r.request_id loop
    begin
      body := q.content::json;
      if q.status_code = 200 then
        if q.kind = 'media' then
          insert into settings values ('ig_media', (select coalesce(json_agg(e->>'id'), '[]'::json)::text from json_array_elements(body->'data') e))
            on conflict (key) do update set value = excluded.value;
        elsif q.kind = 'profile' then
          insert into settings values ('followers', body->>'followers_count') on conflict (key) do update set value = excluded.value;
          insert into settings values ('instagram', lower(body->>'username')) on conflict (key) do update set value = excluded.value;
        elsif q.kind = 'comments' then
          for c in select * from json_array_elements(body->'data') loop
            perform hartna_ingest_comment(c->>'id', coalesce(c->'from'->>'username', c->>'username'), q.media_id, c->>'text', (c->>'timestamp')::timestamptz);
          end loop;
        elsif q.kind = 'accounts' then
          -- the first Page that has an Instagram account linked
          select e into c from json_array_elements(body->'data') e where e->'instagram_business_account' is not null limit 1;
          if c is null then
            insert into settings values ('ig_last_error', now() || ' no Facebook Page with a linked Instagram account') on conflict (key) do update set value = excluded.value;
          else
            insert into settings values ('ig_user_id', c->'instagram_business_account'->>'id') on conflict (key) do update set value = excluded.value;
            insert into settings values ('ig_page_token', c->>'access_token') on conflict (key) do update set value = excluded.value;
          end if;
        elsif q.kind = 'windsor' then
          for c in select * from json_array_elements(body->'data') loop
            if coalesce(c->>'comment_id', '') <> '' and coalesce(c->>'comment_username', '') <> '' then
              perform hartna_ingest_comment(c->>'comment_id', c->>'comment_username', c->>'media_id', c->>'comment_text', (c->>'comment_timestamp')::timestamptz);
            end if;
          end loop;
          insert into settings values ('ig_last_sync', now()::text) on conflict (key) do update set value = excluded.value;
        elsif q.kind = 'refresh' and body->>'access_token' is not null then
          update settings set value = body->>'access_token' where key = 'ig_token';
        end if;
      else
        insert into settings values ('ig_last_error', now() || ' ' || left(q.content, 500)) on conflict (key) do update set value = excluded.value;
      end if;
    exception when others then
      insert into settings values ('ig_last_error', now() || ' ' || sqlerrm) on conflict (key) do update set value = excluded.value;
    end;
    delete from ig_requests where request_id = q.request_id;
  end loop;
  delete from ig_requests where created_at < now() - interval '1 hour';
end $$;

revoke all on function hartna_poll_windsor(), hartna_process_instagram() from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('hartna-windsor-api', '*/15 * * * *', 'select hartna_poll_windsor()');
    perform cron.schedule('hartna-process', '* * * * *', 'select hartna_process_instagram()');
  end if;
end $$;

-- ---------- then, in a NEW query: put your Windsor API key instead of PASTE_KEY_HERE ----------
-- insert into settings values ('windsor_api_key', 'PASTE_KEY_HERE') on conflict (key) do update set value = excluded.value;
-- select hartna_poll_windsor();
