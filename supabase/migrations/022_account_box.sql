-- مدينتنا: صندوق «حسابي» الصغير.
-- 1) Nobody sells their house any more (list_house and buy_house), and houses still listed go off the market.
-- 2) An age is only for its owner: my_profile returns it, the public get_city no longer does.
begin;

revoke all on function list_house(text, bigint, int, text), buy_house(text, bigint) from public, anon, authenticated;
update items set for_sale = null, for_sale_to = null where for_sale is not null;

-- same as 011, without the age
create or replace function get_city() returns json
language sql stable security definer set search_path = public as $$
  select json_build_object(
    'followers', coalesce((select value::int from settings where key = 'followers'), (select count(*) from players)),
    'instagram', (select value from settings where key = 'instagram'),
    'now', now(),
    'mall', json_build_object('apartmentPrice', coalesce(hartna_price('apartment'), 0), 'top', coalesce((select json_agg(json_build_object('username', username, 'wealth', wealth) order by rank)
              from weekly_top where closed_at = (select max(closed_at) from weekly_top)), '[]'::json)),
    'residents', coalesce((select json_agg(json_build_object(
        'username', p.username, 'name', p.display_name, 'number', p.number,
        'outfit', p.outfit, 'joinedAt', p.joined_at, 'verified', p.verified,
        'balance', round(p.balance, 2), 'balanceAt', p.balance_at, 'income', hartna_income(p.username),
        'assets', coalesce((select json_agg(json_build_object('id', i.id, 'type', i.type, 'ref', i.ref,
                   'plotIndex', i.plot_index, 'forSale', i.for_sale, 'forSaleTo', i.for_sale_to) order by i.id)
                   from items i where i.owner = p.username), '[]'::json)
      ) order by p.number) from players p), '[]'::json)
  )
$$;

commit;
notify pgrst, 'reload schema';
