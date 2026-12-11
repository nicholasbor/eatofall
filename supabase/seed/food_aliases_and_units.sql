-- Everyday names (aliases) and unit sizes for common foods.
-- Safe to run again. Run it after seed/fsanz_foods.sql.
--
-- Each line names the FSANZ food by its exact name, so this file is readable.
-- If a name isn't found (a typo, or FSANZ renamed it), the whole file stops
-- with an error naming it, instead of silently skipping the line.
--
-- Aliases pick the plain, everyday version of a food: "milk" is regular-fat
-- cow's milk, "egg" is a whole raw egg. Recipes weigh ingredients raw unless
-- the name says otherwise, so aliases point at raw or as-sold entries.

begin;

create temporary table alias_input (alias text, food_name text) on commit drop;

insert into alias_input (alias, food_name) values
  -- dairy and eggs
  ('egg',                  'Egg, chicken, whole, raw'),
  ('whole egg',            'Egg, chicken, whole, raw'),
  ('egg white',            'Egg, chicken, white (albumen), raw'),
  ('egg yolk',             'Egg, chicken, yolk, raw'),
  ('boiled egg',           'Egg, chicken, whole, hard-boiled'),
  ('hard boiled egg',      'Egg, chicken, whole, hard-boiled'),
  ('poached egg',          'Egg, chicken, whole, poached'),
  ('fried egg',            'Egg, chicken, whole, fried, no fat added'),
  ('milk',                 'Milk, cow, fluid, regular fat (~3.5%)'),
  ('full cream milk',      'Milk, cow, fluid, regular fat (~3.5%)'),
  ('whole milk',           'Milk, cow, fluid, regular fat (~3.5%)'),
  ('light milk',           'Milk, cow, fluid, reduced fat (~1%)'),
  ('reduced fat milk',     'Milk, cow, fluid, reduced fat (~1%)'),
  ('skim milk',            'Milk, cow, fluid, skim (~0.15% fat)'),
  ('lactose free milk',    'Milk, cow, fluid, lactose free, regular fat (~3.5%)'),
  ('soy milk',             'Soy beverage, regular fat (~3%), added Ca'),
  ('almond milk',          'Almond beverage, no added sugar, added Ca'),
  ('butter',               'Butter, plain, salted'),
  ('unsalted butter',      'Butter, plain, no added salt'),
  ('cream',                'Cream, thickened, regular fat (~35%)'),
  ('thickened cream',      'Cream, thickened, regular fat (~35%)'),
  ('sour cream',           'Cream, sour, regular fat'),
  ('yoghurt',              'Yoghurt, natural, regular fat (~3%)'),
  ('natural yoghurt',      'Yoghurt, natural, regular fat (~3%)'),
  ('plain yoghurt',        'Yoghurt, natural, regular fat (~3%)'),
  ('greek yoghurt',        'Yoghurt, natural, regular fat (~3%)'),
  ('greek yoghurt plain',  'Yoghurt, natural, regular fat (~3%)'),
  ('cheese',               'Cheese, cheddar, natural, regular fat'),
  ('cheddar',              'Cheese, cheddar, natural, regular fat'),
  ('cheddar cheese',       'Cheese, cheddar, natural, regular fat'),
  ('tasty cheese',         'Cheese, cheddar, natural, regular fat'),
  ('light cheese',         'Cheese, cheddar, natural, reduced fat (~25%)'),
  ('mozzarella',           'Cheese, mozzarella'),
  ('parmesan',             'Cheese, parmesan, fresh, regular fat'),
  ('feta',                 'Cheese, fetta (feta)'),
  ('fetta',                'Cheese, fetta (feta)'),
  ('ricotta',              'Cheese, ricotta'),
  ('cottage cheese',       'Cheese, cottage'),
  ('cream cheese',         'Cheese, cream, plain'),
  ('halloumi',             'Cheese, haloumi (halloumi)'),

  -- meat, poultry, fish
  ('mince',                'Beef, mince, regular fat, raw'),
  ('beef mince',           'Beef, mince, regular fat, raw'),
  ('lean beef mince',      'Beef, mince, lower fat, raw'),
  ('lean mince',           'Beef, mince, lower fat, raw'),
  ('heart smart mince',    'Beef, mince, lower fat, raw'),
  ('lamb mince',           'Lamb, mince, raw'),
  ('pork mince',           'Pork, mince, untrimmed, raw'),
  ('chicken mince',        'Chicken, mince, raw'),
  ('chicken breast',       'Chicken, breast, lean flesh, raw'),
  ('chicken breast fillet','Chicken, breast, lean flesh, raw'),
  ('chicken thigh',        'Chicken, thigh, lean flesh, raw'),
  ('chicken thigh fillet', 'Chicken, thigh, lean flesh, raw'),
  ('steak',                'Beef, rump steak, lean, raw'),
  ('beef steak',           'Beef, rump steak, lean, raw'),
  ('rump steak',           'Beef, rump steak, lean, raw'),
  ('sirloin steak',        'Beef, sirloin steak, lean, raw'),
  ('porterhouse steak',    'Beef, sirloin steak, lean, raw'),
  ('scotch fillet',        'Beef, steak, boneless, scotch fillet, lean, raw'),
  ('eye fillet',           'Beef, steak, boneless, fillet or tenderloin, lean, raw'),
  ('salmon',               'Salmon, Atlantic, fillet, raw'),
  ('salmon fillet',        'Salmon, Atlantic, fillet, raw'),
  ('canned tuna',          'Tuna, unflavoured, canned in water, drained'),
  ('tuna in springwater',  'Tuna, unflavoured, canned in water, drained'),
  ('tuna in brine',        'Tuna, canned in brine, drained'),
  ('prawn',                'Prawn, flesh, raw (green)'),

  -- grains, bread, pasta
  ('rice',                 'Rice, white, uncooked'),
  ('white rice',           'Rice, white, uncooked'),
  ('basmati rice',         'Rice, white, uncooked'),
  ('jasmine rice',         'Rice, white, uncooked'),
  ('brown rice',           'Rice, brown, uncooked'),
  ('cooked rice',          'Rice, white, boiled or rice cooker, no added salt'),
  ('cooked brown rice',    'Rice, brown, boiled, no added salt'),
  ('oats',                 'Oats, rolled, uncooked'),
  ('rolled oats',          'Oats, rolled, uncooked'),
  ('porridge oats',        'Oats, rolled, uncooked'),
  ('flour',                'Flour, wheat, white, plain'),
  ('plain flour',          'Flour, wheat, white, plain'),
  ('self raising flour',   'Flour, wheat, white, self-raising'),
  ('wholemeal flour',      'Flour, wheat, wholemeal, plain'),
  ('cornflour',            'Flour, cornflour, from maize & wheat starch'),
  ('bread',                'Bread, from white flour'),
  ('white bread',          'Bread, from white flour'),
  ('wholemeal bread',      'Bread, from wholemeal flour'),
  ('multigrain bread',     'Bread, mixed grain'),
  ('sourdough',            'Bread, from white flour, sour dough, commercial'),
  ('sourdough bread',      'Bread, from white flour, sour dough, commercial'),
  ('wrap',                 'Bread, wrap, white, commercial'),
  ('tortilla',             'Bread, tortilla, white, commercial'),
  ('pasta',                'Pasta, white wheat flour, dry'),
  ('dry pasta',            'Pasta, white wheat flour, dry'),
  ('spaghetti',            'Pasta, white wheat flour, dry'),
  ('penne',                'Pasta, white wheat flour, dry'),
  ('fusilli',              'Pasta, white wheat flour, dry'),
  ('wholemeal pasta',      'Pasta, wholemeal wheat flour, dry'),
  ('egg noodles',          'Noodle, wheat with egg, plain, boiled, no added fat'),
  ('rice noodles',         'Noodle, rice stick, boiled, drained'),
  ('couscous',             'Couscous, uncooked'),
  ('quinoa',               'Quinoa, uncooked'),
  ('weet bix',             'Breakfast cereal, whole wheat, biscuit, added vitamins & minerals (Sanitarium Weet Bix)'),

  -- fruit and vegetables
  ('banana',               'Banana, cavendish, peeled, raw'),
  ('apple',                'Apple, red skin, unpeeled, raw'),
  ('green apple',          'Apple, granny-smith, unpeeled, raw'),
  ('pear',                 'Pear, green skin, unpeeled, raw'),
  ('orange',               'Orange, peeled, raw'),
  ('lemon',                'Lemon, peeled, raw'),
  ('lime',                 'Lime, peeled, raw'),
  ('mango',                'Mango, peeled, raw'),
  ('frozen blueberries',   'Blueberry, purchased frozen'),
  ('frozen berries',       'Blueberry, purchased frozen'),
  ('avocado',              'Avocado, hass, raw'),
  ('onion',                'Onion, mature, brown skinned, peeled, raw'),
  ('brown onion',          'Onion, mature, brown skinned, peeled, raw'),
  ('white onion',          'Onion, mature, white skinned, peeled, fresh, raw'),
  ('red onion',            'Onion, mature, red skinned, raw'),
  ('spring onion',         'Onion, spring, fresh, raw'),
  ('shallot',              'Onion, spring, fresh, raw'),
  ('garlic',               'Garlic, peeled, fresh, raw'),
  ('garlic clove',         'Garlic, peeled, fresh, raw'),
  ('tomato',               'Tomato, common, raw'),
  ('canned tomato',        'Tomato, whole, canned in tomato juice, undrained'),
  ('tinned tomato',        'Tomato, whole, canned in tomato juice, undrained'),
  ('diced tomato',         'Tomato, whole, canned in tomato juice, undrained'),
  ('crushed tomato',       'Tomato, whole, canned in tomato juice, undrained'),
  ('tomato paste',         'Tomato, paste, with added salt'),
  ('potato',               'Potato, pale skin, peeled, raw'),
  ('white potato',         'Potato, pale skin, peeled, raw'),
  ('sweet potato',         'Sweet potato, orange flesh, peeled, fresh, raw'),
  ('kumara',               'Sweet potato, orange flesh, peeled, fresh, raw'),
  ('carrot',               'Carrot, mature, peeled, fresh, raw'),
  ('pumpkin',              'Pumpkin, peeled, fresh, raw'),
  ('butternut pumpkin',    'Pumpkin, butternut, peeled, fresh, raw'),
  ('zucchini',             'Zucchini, green skin, fresh, unpeeled, raw'),
  ('capsicum',             'Capsicum, red, fresh, raw'),
  ('cucumber',             'Cucumber, common, unpeeled, raw'),
  ('lebanese cucumber',    'Cucumber, Lebanese, unpeeled, raw'),
  ('lettuce',              'Lettuce, iceberg, raw'),
  ('cos lettuce',          'Lettuce, cos, raw'),
  ('spinach',              'Spinach, baby, fresh, raw'),
  ('baby spinach',         'Spinach, baby, fresh, raw'),
  ('mushroom',             'Mushroom, common, fresh, raw'),
  ('broccoli',             'Broccoli, fresh, raw'),
  ('cauliflower',          'Cauliflower, fresh, raw'),
  ('green bean',           'Bean, green, fresh, raw'),
  ('frozen pea',           'Pea, green, frozen, boiled, drained'),
  ('pea',                  'Pea, green, fresh, raw'),
  ('corn',                 'Corn, fresh on cob, raw'),
  ('corn kernel',          'Corn, kernels, purchased frozen, raw'),
  ('frozen mixed vegetable','Mixed vegetables, purchased frozen, carrot, corn & pea/bean, boiled, drained'),
  ('cabbage',              'Cabbage, white, raw'),
  ('kale',                 'Kale, raw'),
  ('celery',               'Celery, fresh, raw'),

  -- legumes, nuts, seeds
  ('chickpea',             'Chickpea, canned, drained'),
  ('canned chickpea',      'Chickpea, canned, drained'),
  ('dried chickpea',       'Chickpea, dried'),
  ('lentil',               'Lentil, dried, boiled, drained'),
  ('red lentil',           'Lentil, red, hulled, dry'),
  ('kidney bean',          'Bean, red kidney, canned, drained'),
  ('red kidney bean',      'Bean, red kidney, canned, drained'),
  ('baked bean',           'Baked beans, canned in tomato sauce'),
  ('tofu',                 'Tofu (soy bean curd), firm, as purchased'),
  ('firm tofu',            'Tofu (soy bean curd), firm, as purchased'),
  ('almond',               'Nut, almond, with skin, raw, unsalted'),
  ('cashew',               'Nut, cashew, raw, unsalted'),
  ('walnut',               'Nut, walnut, raw, unsalted'),
  ('peanut',               'Nut, peanut, without skin, roasted, with oil, unsalted'),
  ('peanut butter',        'Peanut butter, smooth & crunchy, no added sugar or salt'),
  ('chia seed',            'Seed, chia, dried'),
  ('hummus',               'Dip, hummus (hommus), commercial'),
  ('tahini',               'Tahini, sesame seed pulp'),
  ('granola',              'Muesli, granola, toasted, added nuts & seeds, unfortified'),
  ('muesli',               'Muesli, untoasted or natural style, added dried fruit, unfortified'),

  -- oils, sauces, pantry basics
  ('olive oil',            'Oil, olive'),
  ('extra virgin olive oil','Oil, olive'),
  ('canola oil',           'Oil, canola'),
  ('vegetable oil',        'Oil, vegetable'),
  ('sesame oil',           'Oil, sesame'),
  ('coconut oil',          'Oil, coconut'),
  ('coconut milk',         'Coconut, milk, canned, regular fat'),
  ('light coconut milk',   'Coconut, milk, canned, reduced fat'),
  ('coconut cream',        'Coconut, cream, regular fat'),
  ('soy sauce',            'Sauce, soy, commercial'),
  ('fish sauce',           'Sauce, fish, commercial'),
  ('oyster sauce',         'Sauce, oyster, commercial'),
  ('tomato sauce',         'Sauce, tomato, commercial'),
  ('mayonnaise',           'Mayonnaise, traditional (>65% fat), commercial'),
  ('stock',                'Stock, liquid, all flavours (except fish), prepared from commercial powder or cube'),
  ('chicken stock',        'Stock, liquid, all flavours (except fish), prepared from commercial powder or cube'),
  ('beef stock',           'Stock, liquid, all flavours (except fish), prepared from commercial powder or cube'),
  ('vegetable stock',      'Stock, liquid, all flavours (except fish), prepared from commercial powder or cube'),
  ('honey',                'Honey'),
  ('sugar',                'Sugar, white, granulated or lump'),
  ('white sugar',          'Sugar, white, granulated or lump'),
  ('brown sugar',          'Sugar, brown'),
  ('salt',                 'Salt, table, iodised'),
  ('cumin',                'Cumin (cummin) seed, dried, ground'),
  ('ground cumin',         'Cumin (cummin) seed, dried, ground'),
  ('paprika',              'Paprika, dry powder'),
  ('smoked paprika',       'Paprika, dry powder'),
  ('cinnamon',             'Cinnamon, dried, ground'),
  ('curry powder',         'Curry powder'),
  ('pepper',               'Pepper, black, ground'),
  ('black pepper',         'Pepper, black, ground'),
  ('water',                'Water, tap'),
  ('lemon juice',          'Juice, lemon'),
  ('lime juice',           'Juice, lime'),
  ('vinegar',              'Vinegar (except balsamic vinegar)'),
  ('balsamic vinegar',     'Vinegar, balsamic');

-- Stop if any name doesn't match exactly one FSANZ food
do $$
declare
  v_missing text;
begin
  select string_agg(i.food_name, '; ') into v_missing
    from alias_input i
   where not exists (select 1 from public.foods f where f.source = 'fsanz' and f.name = i.food_name);
  if v_missing is not null then
    raise exception 'These FSANZ names were not found: %', v_missing;
  end if;
end;
$$;

insert into public.food_aliases (alias, food_id)
select public.normalise_food_name(i.alias), f.food_id
  from alias_input i
  join public.foods f on f.source = 'fsanz' and f.name = i.food_name
on conflict (alias) do update set food_id = excluded.food_id;

-- ---------------------------------------------------------------------------
-- Unit sizes: grams of edible food in one unit. Typical Australian sizes;
-- spoons and cups are Australian measures (tbsp = 20 mL, tsp = 5 mL, cup = 250 mL).
-- ---------------------------------------------------------------------------
create temporary table unit_input (food_name text, unit text, grams numeric) on commit drop;

insert into unit_input (food_name, unit, grams) values
  ('Egg, chicken, whole, raw',                    'each',  50),
  ('Banana, cavendish, peeled, raw',              'each', 120),
  ('Apple, red skin, unpeeled, raw',              'each', 150),
  ('Orange, peeled, raw',                         'each', 130),
  ('Lemon, peeled, raw',                          'each',  80),
  ('Avocado, hass, raw',                          'each', 150),
  ('Onion, mature, brown skinned, peeled, raw',   'each', 150),
  ('Onion, mature, red skinned, raw',             'each', 150),
  ('Garlic, peeled, fresh, raw',                  'clove',  5),
  ('Tomato, common, raw',                         'each', 120),
  ('Potato, pale skin, peeled, raw',              'each', 170),
  ('Carrot, mature, peeled, fresh, raw',          'each', 120),
  ('Zucchini, green skin, fresh, unpeeled, raw',  'each', 200),
  ('Capsicum, red, fresh, raw',                   'each', 160),
  ('Bread, from white flour',                     'slice', 35),
  ('Bread, from wholemeal flour',                 'slice', 38),
  ('Bread, mixed grain',                          'slice', 40),
  ('Bread, wrap, white, commercial',              'each',  60),
  ('Breakfast cereal, whole wheat, biscuit, added vitamins & minerals (Sanitarium Weet Bix)', 'each', 16),
  ('Tomato, whole, canned in tomato juice, undrained', 'can', 400),
  ('Chickpea, canned, drained',                   'can', 250),
  ('Bean, red kidney, canned, drained',           'can', 250),
  ('Tuna, unflavoured, canned in water, drained', 'can',  70),
  ('Rice, white, boiled or rice cooker, no added salt', 'cup', 185),
  ('Rice, white, uncooked',                       'cup', 200),
  ('Oats, rolled, uncooked',                      'cup',  90),
  ('Flour, wheat, white, plain',                  'cup', 150),
  ('Milk, cow, fluid, regular fat (~3.5%)',       'cup', 258),
  ('Milk, cow, fluid, skim (~0.15% fat)',         'cup', 259),
  ('Yoghurt, natural, regular fat (~3%)',         'cup', 260),
  ('Spinach, baby, fresh, raw',                   'cup',  30),
  ('Pea, green, frozen, boiled, drained',         'cup', 160),
  ('Oil, olive',                                  'tbsp',  18),
  ('Oil, olive',                                  'tsp',  4.6),
  ('Butter, plain, salted',                       'tbsp',  20),
  ('Peanut butter, smooth & crunchy, no added sugar or salt', 'tbsp', 20),
  ('Honey',                                       'tbsp',  28),
  ('Sauce, soy, commercial',                      'tbsp',  21),
  ('Sugar, white, granulated or lump',            'tsp',    4),
  ('Salt, table, iodised',                        'tsp',    6);

do $$
declare
  v_missing text;
begin
  select string_agg(i.food_name, '; ') into v_missing
    from unit_input i
   where not exists (select 1 from public.foods f where f.source = 'fsanz' and f.name = i.food_name);
  if v_missing is not null then
    raise exception 'These FSANZ names were not found: %', v_missing;
  end if;
end;
$$;

insert into public.unit_conversions (food_id, unit, grams)
select f.food_id, i.unit, i.grams
  from unit_input i
  join public.foods f on f.source = 'fsanz' and f.name = i.food_name
on conflict (food_id, unit) do update set grams = excluded.grams;

commit;
