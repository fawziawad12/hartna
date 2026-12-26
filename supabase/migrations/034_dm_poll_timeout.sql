-- مدينتنا: أول طلب للخاص من Windsor بياخد أكتر من دقيقة، فمنستنى أطول
-- Windsor's first DM answer took over 60 s on the live database (2026-12-26); wait longer, and keep the reason when it fails.
create or replace function hartna_poll_dms() returns void
language plpgsql security definer set search_path = public as $$
declare v text := (select value from settings where key = 'windsor_api_key'); k text; rid bigint;
begin
  k := coalesce(substring(v from 'api_key=([^&]+)'), trim(v));
  if k is null or k = '' or not exists (select 1 from login_codes where not verified and expires > now()) then return; end if;
  select net.http_get('https://connectors.windsor.ai/instagram?date_preset=last_3dT'
    || '&fields=message_id,message_text,message_timestamp,message_from_username'
    || '&select_accounts=17841449489557973&api_key=' || k, timeout_milliseconds := 150000) into rid;
  insert into dm_requests (request_id) values (rid);
end $$;

create or replace function hartna_process_dms() returns void
language plpgsql security definer set search_path = public as $$
declare q record; m json;
begin
  for q in select r.request_id, h.status_code, h.content, h.error_msg from dm_requests r join net._http_response h on h.id = r.request_id loop
    begin
      if q.status_code = 200 then
        for m in select e from json_array_elements(q.content::json->'data') e where e->>'message_text' ~ '[0-9٠-٩۰-۹]{6}' loop
          perform hartna_claim_by_dm(m->>'message_from_username', m->>'message_text', (m->>'message_timestamp')::timestamptz);
        end loop;
        insert into settings values ('dm_last_sync', now()::text) on conflict (key) do update set value = excluded.value;
      else
        insert into settings values ('dm_last_error', now() || ' ' || left(coalesce(q.content, q.error_msg, 'no answer'), 300)) on conflict (key) do update set value = excluded.value;
      end if;
    exception when others then
      insert into settings values ('dm_last_error', now() || ' ' || sqlerrm) on conflict (key) do update set value = excluded.value;
    end;
    delete from dm_requests where request_id = q.request_id;
  end loop;
  delete from dm_requests where created_at < now() - interval '1 hour';
end $$;
