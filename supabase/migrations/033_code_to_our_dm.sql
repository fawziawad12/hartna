-- مدينتنا: الدخول بالعكس: الموقع بيعطي كود، والواحد بيبعته هو عالخاص، وبيدخل لحاله. ما منبعت ولا رسالة.
-- Login the other way round (2026-12-26): the site shows a code (request_code), the person sends it to our Instagram DM,
-- and the page that asked for it logs in by itself (check_code). We send nothing, which Instagram refuses or punishes.
-- The DMs come from Windsor, like the comments, so the login can wait until Windsor's copy is refreshed.
begin;

create table if not exists dm_requests (request_id bigint primary key, created_at timestamptz not null default now());
alter table dm_requests enable row level security;
revoke all on dm_requests from public, anon, authenticated;

-- a DM proves who holds the codes written in it; Arabic digits and a code without «HRT-» count too
create or replace function hartna_claim_by_dm(p_username text, p_text text, p_time timestamptz) returns void
language plpgsql security definer set search_path = public as $$
declare u text := hartna_norm(p_username);
  t text := translate(coalesce(p_text, ''), '٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹', '01234567890123456789');
begin
  if u !~ '^[a-z0-9._]{1,30}$' or u = (select value from settings where key = 'instagram') then return; end if;
  update login_codes set verified = true, claimed_by = u
   where not verified and expires > now() and secret_hash is not null
     and p_time > expires - interval '3 days 5 minutes' -- sent after the site gave the code
     and t ~ ('(^|[^0-9])' || substring(code from '[0-9]+$') || '([^0-9]|$)');
end $$;

create or replace function hartna_poll_dms() returns void
language plpgsql security definer set search_path = public as $$
declare v text := (select value from settings where key = 'windsor_api_key'); k text; rid bigint;
begin
  k := coalesce(substring(v from 'api_key=([^&]+)'), trim(v));
  if k is null or k = '' or not exists (select 1 from login_codes where not verified and expires > now()) then return; end if;
  select net.http_get('https://connectors.windsor.ai/instagram?date_preset=last_3dT'
    || '&fields=message_id,message_text,message_timestamp,message_from_username'
    || '&select_accounts=17841449489557973&api_key=' || k, timeout_milliseconds := 60000) into rid;
  insert into dm_requests (request_id) values (rid);
end $$;

create or replace function hartna_process_dms() returns void
language plpgsql security definer set search_path = public as $$
declare q record; m json;
begin
  for q in select r.request_id, h.status_code, h.content from dm_requests r join net._http_response h on h.id = r.request_id loop
    begin
      if q.status_code = 200 then
        for m in select e from json_array_elements(q.content::json->'data') e where e->>'message_text' ~ '[0-9٠-٩۰-۹]{6}' loop
          perform hartna_claim_by_dm(m->>'message_from_username', m->>'message_text', (m->>'message_timestamp')::timestamptz);
        end loop;
        insert into settings values ('dm_last_sync', now()::text) on conflict (key) do update set value = excluded.value;
      else
        insert into settings values ('dm_last_error', now() || ' ' || left(q.content, 300)) on conflict (key) do update set value = excluded.value;
      end if;
    exception when others then
      insert into settings values ('dm_last_error', now() || ' ' || sqlerrm) on conflict (key) do update set value = excluded.value;
    end;
    delete from dm_requests where request_id = q.request_id;
  end loop;
  delete from dm_requests where created_at < now() - interval '1 hour';
end $$;

revoke all on function hartna_claim_by_dm(text, text, timestamptz), hartna_poll_dms(), hartna_process_dms() from public, anon, authenticated;

do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('hartna-dms', '7,22,37,52 * * * *', 'select hartna_poll_dms()');
    perform cron.schedule('hartna-dms-read', '* * * * *', 'select hartna_process_dms()');
  end if;
end $$;
commit;
