-- مدينتنا: الكود بيشتغل حتى لو الواحد غلط باسمه بالموقع.
-- The comment proves who owns the Instagram account, so the code logs in the COMMENTER,
-- whatever name was typed on the site (people typed "safe_200_8" for safe200_8, etc).
alter table login_codes add column if not exists claimed_by text;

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
  if today < 10 then
    perform hartna_settle(u);
    update players set balance = balance + 5, comments = comments + 1 where username = u;
    update comments set rewarded = true where id = p_id;
  end if;
end $$;

create or replace function check_code(p_username text, p_code text) returns json
language plpgsql security definer set search_path = public as $$
declare u text := hartna_norm(p_username); lc login_codes; who text; tok text;
begin
  select * into lc from login_codes
   where (username = u or claimed_by = u) and code = upper(trim(p_code)) and expires > now() limit 1;
  if not found then return json_build_object('status', 'expired'); end if;
  if not lc.verified then return json_build_object('status', 'waiting'); end if;
  who := coalesce(lc.claimed_by, lc.username);
  perform hartna_add_resident(who);
  tok := encode(extensions.gen_random_bytes(24), 'hex');
  update players set session_hash = encode(extensions.digest(tok, 'sha256'), 'hex'), verified = true where username = who;
  delete from login_codes where username = lc.username;
  return json_build_object('status', 'ok', 'token', tok, 'username', who);
end $$;

revoke all on function hartna_ingest_comment(text, text, text, text, timestamptz) from public, anon, authenticated;
grant execute on function check_code(text, text) to anon, authenticated;

-- the two codes that came in under a different spelling (2026-12-21)
update login_codes set verified = true, claimed_by = 'safe200_8' where code = 'HRT-5227' and expires > now();
update login_codes set verified = true, claimed_by = 'hamadi_kentache' where code = 'HRT-6231' and expires > now();


-- comments up to 2026-12-22 04:21 UTC (72 comments, 41 people); already-added ids are skipped
select hartna_ingest_comment(id, u, m, t, ts) from (values
('17993168508083507','r.hywg','17930947107205799','أنا','2026-12-21T21:10:32Z'::timestamptz),
('18087245738355667','r.hywg','17930947107205799','❤️','2026-12-21T21:10:35Z'::timestamptz),
('18363534733172305','o.5.8','17930947107205799','S6o','2026-12-21T21:12:33Z'::timestamptz),
('18157238443517012','mo.hamadswed','17930947107205799','HRT-0748','2026-12-21T21:15:38Z'::timestamptz),
('18146950666758758','ahmad_alasmar_l','17930947107205799','AHMAD','2026-12-21T21:21:26Z'::timestamptz),
('18091232609321871','ghada._.111','17930947107205799','Ghada','2026-12-21T21:35:21Z'::timestamptz),
('17996024594858258','eboomousa','17930947107205799','Ibaa','2026-12-21T21:40:51Z'::timestamptz),
('17925000096242245','ahmedelgoui','17930947107205799','Ahmed','2026-12-21T21:54:35Z'::timestamptz),
('17936635119424383','zouhair_.xo._.48','17930947107205799','Zouhair kanaan','2026-12-21T22:11:58Z'::timestamptz),
('18109067165372041','ie.r8an','17930947107205799','❤️❤️','2026-12-21T22:12:22Z'::timestamptz),
('18347103658257438','k_oz1','17930947107205799','Nurse Turki','2026-12-21T22:12:52Z'::timestamptz),
('18119267813595527','mo_ha_m.ed','17930947107205799','MOHAMED','2026-12-21T22:15:14Z'::timestamptz),
('18112201163359912','zouhair_.xo._.48','17930947107205799','HRT-5192','2026-12-21T22:15:46Z'::timestamptz),
('18118231643580703','nashat_adya','17930947107205799','Nashat_adya','2026-12-21T22:25:35Z'::timestamptz),
('17931100086442202','falcon_ofprey','17930947107205799','الصقر الجارح','2026-12-21T22:26:24Z'::timestamptz),
('18135910450829782','hsnalbarwntfg','17930947107205799','حسن البارون','2026-12-21T22:27:23Z'::timestamptz),
('17982701976154345','_lsa.4','17930947107205799','HRT-3881','2026-12-21T22:28:16Z'::timestamptz),
('18154677664563689','falcon_ofprey','17930947107205799','@falcon_ofprey','2026-12-21T22:30:26Z'::timestamptz),
('17993461011082760','m.oq.q','17930947107205799','Q','2026-12-21T22:31:02Z'::timestamptz),
('18462012118121920','ranchan965','17930947107205799','Ranchan','2026-12-21T22:31:41Z'::timestamptz),
('18147137212839199','falcon_ofprey','17930947107205799','HRT-8978','2026-12-21T22:31:59Z'::timestamptz),
('17949802527090513','eyadmuhammed_0','17930947107205799','Eyad_muhammed','2026-12-21T22:35:09Z'::timestamptz),
('17924588337536644','nuxy.314','17930947107205799','أنا أنا','2026-12-21T22:40:59Z'::timestamptz),
('17975238374965392','yaso_h00','17930947107205799','ام احمد','2026-12-21T22:41:38Z'::timestamptz),
('17994425586084701','ayafhdd','17930947107205799','Aya','2026-12-21T22:43:04Z'::timestamptz),
('17970709731250073','el_dod137','17930947107205799','@eyadmuhammed_0 سيبكو من الاهتم دا محدش يعملو بيوت','2026-12-21T22:45:05Z'::timestamptz),
('18124070419781522','el_dod137','17930947107205799','@eyadmuhammed_0 يهتم','2026-12-21T22:45:12Z'::timestamptz),
('17994831474094747','_8hkn','17930947107205799','اسامه','2026-12-21T22:45:36Z'::timestamptz),
('17894155269479310','eyadmuhammed_0','17930947107205799','@el_dod137 عليا الطلاق هحط اسمك انت كمان','2026-12-21T22:46:47Z'::timestamptz),
('18106047791419427','jawad._.bzn','17930947107205799','Jawad❤️🙌','2026-12-21T22:47:02Z'::timestamptz),
('17943298197123655','b0da.vv','17930947107205799','HRT-8826','2026-12-21T22:49:18Z'::timestamptz),
('18149303011610161','hassen_km','17930947107205799','Hassen km','2026-12-21T22:49:30Z'::timestamptz),
('18108197966419353','m.ojt','17930947107205799','HRT-3512','2026-12-21T22:49:51Z'::timestamptz),
('18135151090835498','el_dod137','17930947107205799','@eyadmuhammed_0 بس يلا','2026-12-21T22:50:15Z'::timestamptz),
('17941601154410585','_itss__saif_','17930947107205799','سيف','2026-12-21T22:56:51Z'::timestamptz),
('17924250606517471','_itss__saif_','17930947107205799','سيف سيف','2026-12-21T22:57:24Z'::timestamptz),
('18083953595473795','_itss__saif_','17930947107205799','سيف','2026-12-21T22:57:26Z'::timestamptz),
('17877248796648584','_itss__saif_','17930947107205799','سيف','2026-12-21T22:57:28Z'::timestamptz),
('18064948862555889','_itss__saif_','17930947107205799','سيف','2026-12-21T22:57:30Z'::timestamptz),
('18158550022545343','_itss__saif_','17930947107205799','سيف','2026-12-21T22:57:33Z'::timestamptz),
('18119407873875387','_itss__saif_','17930947107205799','سيف','2026-12-21T22:57:35Z'::timestamptz),
('17924240466549617','_itss__saif_','17930947107205799','سيف','2026-12-21T22:57:38Z'::timestamptz),
('17983400667170693','_itss__saif_','17930947107205799','سيف','2026-12-21T22:57:41Z'::timestamptz),
('18140167093675330','6bnf_','17930947107205799','انا المتابع رقم 67','2026-12-21T22:57:41Z'::timestamptz),
('18138065815810423','_itss__saif_','17930947107205799','سيف','2026-12-21T22:57:46Z'::timestamptz),
('18131859232903123','_itss__saif_','17930947107205799','سيف','2026-12-21T22:57:49Z'::timestamptz),
('18114469430637601','_itss__saif_','17930947107205799','سيف','2026-12-21T22:57:51Z'::timestamptz),
('17970573090250788','_itss__saif_','17930947107205799','سيف','2026-12-21T22:57:53Z'::timestamptz),
('18130787275920618','_itss__saif_','17930947107205799','سيف','2026-12-21T22:57:56Z'::timestamptz),
('17872115088672108','_itss__saif_','17930947107205799','سيف','2026-12-21T22:57:58Z'::timestamptz),
('18114564083305835','_itss__saif_','17930947107205799','سيف','2026-12-21T22:58:01Z'::timestamptz),
('18022687322767861','_itss__saif_','17930947107205799','سيف','2026-12-21T22:58:04Z'::timestamptz),
('18182204965455123','_itss__saif_','17930947107205799','سيف','2026-12-21T22:58:06Z'::timestamptz),
('18132324457876841','_itss__saif_','17930947107205799','سيف','2026-12-21T22:58:10Z'::timestamptz),
('17938243665422275','_itss__saif_','17930947107205799','سيف','2026-12-21T22:58:16Z'::timestamptz),
('18125118968080861','shabaan_aymen','17930947107205799','❤️','2026-12-21T23:00:19Z'::timestamptz),
('18119863031276146','almhamed_f16','17930947107205799','ابراهيم آلمحاميد','2026-12-21T23:04:41Z'::timestamptz),
('18135318070854075','n.ato11','17930947107205799','N.ato11','2026-12-21T23:06:31Z'::timestamptz),
('17961735711282171','x._malk._x','17930947107205799','HRT-1279','2026-12-21T23:11:45Z'::timestamptz),
('18129781141698159','ali4532729','17930947107205799','فيك تسميني انبرطور','2026-12-21T23:47:52Z'::timestamptz),
('18119694422144014','hussein_meamar_','17930947107205799','HRT-4842','2026-12-22T00:02:31Z'::timestamptz),
('18154348969482915','mohamad.ad001','17930947107205799','Mohammad','2026-12-22T00:06:28Z'::timestamptz),
('18194992846415495','mohamad.ad001','17930947107205799','HRT-1001','2026-12-22T00:09:07Z'::timestamptz),
('18109299314377435','a6l.j','17930947107205799','a6l.j','2026-12-22T00:11:27Z'::timestamptz),
('18085460798719249','16_mooh_ben','17930947107205799','Moha.bendhbia','2026-12-22T01:03:13Z'::timestamptz),
('18035723870873244','b0__sd','17930947107205799','🙌','2026-12-22T03:05:57Z'::timestamptz),
('18364777975216751','we.85s','17930947107205799','HRT-3420','2026-12-22T04:01:18Z'::timestamptz),
('17971977204231919','_ym711_','17930947107205799','Yousef_0','2026-12-22T04:21:20Z'::timestamptz),
('18422276878087137','m.ojt','18120783077276939','HRT-3512','2026-12-21T22:55:50Z'::timestamptz),
('17928182040223681','m.ojt','18126325504988279','HRT-3512','2026-12-21T22:55:58Z'::timestamptz),
('18114516374190783','hassen_km','18126325504988279','HRT-0466','2026-12-22T01:07:32Z'::timestamptz),
('18658691986049401','we.85s','18126325504988279','Wessam','2026-12-22T04:03:33Z'::timestamptz)
) v(id, u, m, t, ts) order by ts;

select (select count(*) from players) as residents,
       (select string_agg(username||':'||verified||':'||coalesce(claimed_by,''), ', ') from login_codes) as codes;
