-- Windsor sends the newest comment first, so a batch gave the last houses to the latest people.
-- Process every batch oldest first. Same function as 008 except for the "order by". Safe to run twice.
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
          for c in select e from json_array_elements(body->'data') e
                    order by nullif(e->>'comment_timestamp', '')::timestamptz nulls last, e->>'comment_id' loop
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

-- joined_at = the person's first comment (lya.lo7 and others got the time of the latest one); balances are not touched
update players p set joined_at = f.first
  from (select username, min(created_at) as first from comments group by username) f
 where f.username = p.username and f.first < p.joined_at and p.joined_at > '2026-12-22 22:30+00';
