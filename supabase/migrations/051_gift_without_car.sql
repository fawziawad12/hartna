-- The gift box without the car (FAWZI, 2026-12-31): its 2.5% went to the look. The same gifts as GIFTS in src/economy.js.
-- Nobody had won a car. The part for a car in take_gift (050) is never reached now.
create or replace function hartna_gift(p_roll float8) returns text
language sql immutable as $$
  -- a look 60.5%, 250 15%, a stall 12%, 500 6%, a shop 5%, a house 1.5%; no car (FAWZI, 2026-12-31)
  select case when p_roll < 0.605 then 'look' when p_roll < 0.755 then 'money:250' when p_roll < 0.875 then 'stall'
              when p_roll < 0.935 then 'money:500' when p_roll < 0.985 then 'shop' else 'house' end
$$;
