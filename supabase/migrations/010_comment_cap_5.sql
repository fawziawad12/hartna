-- Paid comments: max 5 per person per day (was 10). One-time gift for _itss__saif_ (2026-12-22).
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
  if today < 5 then
    perform hartna_settle(u);
    update players set balance = balance + 5, comments = comments + 1 where username = u;
    update comments set rewarded = true where id = p_id;
  end if;
end $$;

-- gift: +5 for each of saif's comments that was not paid yet (once: marks them rewarded)
do $$
declare n int;
begin
  select count(*) into n from comments where username = '_itss__saif_' and not rewarded;
  if n > 0 then
    perform hartna_settle('_itss__saif_');
    update players set balance = balance + 5 * n, comments = comments + n where username = '_itss__saif_';
    update comments set rewarded = true where username = '_itss__saif_' and not rewarded;
  end if;
  raise notice 'saif gift: % comments', n;
end $$;

select (select count(*) from comments where username = '_itss__saif_') saif_comments,
       (select count(*) from comments where username = '_itss__saif_' and rewarded) saif_paid,
       (select round(balance) from players where username = '_itss__saif_') saif_balance,
       position('today < 5' in pg_get_functiondef('hartna_ingest_comment(text,text,text,text,timestamptz)'::regprocedure)) > 0 as cap5;
