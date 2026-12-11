-- Checks on the real FSANZ data, after every seed file has been run.
-- Read-only: changes nothing. Paste into the SQL editor and press Run;
-- success = a result row saying "All data checks passed".
--
-- These pin down the results that matter most: everyday ingredients find the
-- right food, and group tags (which enforce exclusions) are right for staples.

do $$
declare
  v record;
  v_count integer;
  -- ingredient name -> the FSANZ food it must find, confidently
  c_matches constant text[][] := array[
    ['2 eggs',                     'Egg, chicken, whole, raw'],
    ['milk',                       'Milk, cow, fluid, regular fat (~3.5%)'],
    ['Rolled oats',                'Oats, rolled, uncooked'],
    ['greek yoghurt, plain',       'Yoghurt, natural, regular fat (~3%)'],
    ['banana',                     'Banana, cavendish, peeled, raw'],
    ['chicken breast fillets',     'Chicken, breast, lean flesh, raw'],
    ['Woolworths lean beef mince', 'Beef, mince, lower fat, raw'],
    ['brown onions',               'Onion, mature, brown skinned, peeled, raw'],
    ['olive oil',                  'Oil, olive'],
    ['basmati rice',               'Rice, white, uncooked'],
    ['canned chickpeas',           'Chickpea, canned, drained'],
    ['broccoli',                   'Broccoli, fresh, raw'],
    ['red capsicum',               'Capsicum, red, fresh, raw'],
    ['strawberries',               'Strawberry, raw']
  ];
  -- food -> tags it must have (exactly)
  c_tags constant text[][] := array[
    ['Milk, cow, fluid, regular fat (~3.5%)',              '{dairy,lactose}'],
    ['Milk, cow, fluid, lactose free, regular fat (~3.5%)', '{dairy}'],
    ['Cheese, cheddar, natural, regular fat',              '{dairy}'],
    ['Butter, plain, salted',                              '{dairy,lactose}'],
    ['Yoghurt, natural, regular fat (~3%)',                '{dairy,lactose}'],
    ['Oats, rolled, uncooked',                             '{gluten}'],
    ['Rice, white, uncooked',                              '{}'],
    ['Potato, sebago, peeled, boiled, drained',            '{}'],
    ['Pumpkin, butternut, peeled, fresh, raw',             '{}'],
    ['Egg, chicken, whole, raw',                           '{egg}'],
    ['Chicken, breast, lean flesh, raw',                   '{meat,poultry}'],
    ['Beef, mince, regular fat, raw',                      '{meat,red_meat}'],
    ['Bacon, middle rasher, untrimmed, raw',               '{meat,pork,red_meat}'],
    ['Prawn, flesh, raw (green)',                          '{shellfish}'],
    ['Salmon, Atlantic, fillet, raw',                      '{fish}'],
    ['Peanut butter, smooth & crunchy, no added sugar or salt', '{peanut}'],
    ['Nut, almond, with skin, raw, unsalted',              '{tree_nut}'],
    ['Tofu (soy bean curd), firm, as purchased',           '{soy}'],
    ['Sauce, soy, commercial',                             '{gluten,soy}'],
    ['Tahini, sesame seed pulp',                           '{sesame}'],
    ['Coconut, milk, canned, regular fat',                 '{}'],
    ['Bread, from white flour',                            '{gluten}'],
    ['Wine, red, shiraz',                                  '{alcohol}']
  ];
  i integer;
begin
  select count(*) into v_count from public.foods where source = 'fsanz';
  assert v_count >= 1500, format('expected about 1,588 FSANZ foods, found %s', v_count);

  for i in 1 .. array_length(c_matches, 1) loop
    select * into v from public.match_ingredient(c_matches[i][1], 1);
    assert v.food_name = c_matches[i][2] and v.is_confident,
      format('"%s" found "%s" (confident: %s), expected "%s"', c_matches[i][1], v.food_name, v.is_confident, c_matches[i][2]);
  end loop;

  for i in 1 .. array_length(c_tags, 1) loop
    select * into v from public.foods where source = 'fsanz' and name = c_tags[i][1];
    assert found, format('food not found: %s', c_tags[i][1]);
    assert v.food_groups = c_tags[i][2]::text[],
      format('%s has tags %s, expected %s', c_tags[i][1], v.food_groups, c_tags[i][2]);
  end loop;

  -- Nonsense is never confident
  assert not coalesce((select is_confident from public.match_ingredient('unicorn steak', 1)), false), 'unicorn steak';

  -- Every food's kcal is sensible: no more than pure fat (about 900 kcal per 100 g)
  select count(*) into v_count from public.foods where kcal_per_100g > 905;
  assert v_count = 0, format('%s foods have more than 905 kcal per 100 g', v_count);

  raise notice 'All data checks passed';
end;
$$;

select 'All data checks passed' as result;
