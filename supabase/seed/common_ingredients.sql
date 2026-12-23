-- The ingredients offered to the AI when a day is planned without the pantry.
-- Safe to run again: it makes the table match this list exactly.
-- Run it after seed/fsanz_foods.sql and seed/food_group_rules.sql.
--
-- Each line names the FSANZ food by its exact name. If a name isn't found, the
-- whole file stops with an error naming it. To choose what belongs here:
--   * sold in any big Woolworths or Coles, and useful in more than one dish
--   * raw or dry where FSANZ has it, because recipes weigh ingredients raw
--   * one name per food, and no food whose group tags can't be trusted
--     (check with: select name, food_groups from foods where name = '...')

begin;

create temporary table common_input (name text, food_name text) on commit drop;

insert into common_input (name, food_name) values
  -- meat and poultry
  ('chicken breast',        'Chicken, breast, lean flesh, raw'),
  ('chicken thigh',         'Chicken, thigh, lean flesh, raw'),
  ('chicken drumsticks',    'Chicken, drumstick, lean flesh, raw'),
  ('chicken mince',         'Chicken, mince, raw'),
  ('turkey breast',         'Turkey, breast, lean flesh, raw'),
  ('lean beef mince',       'Beef, mince, lower fat, raw'),
  ('beef mince',            'Beef, mince, regular fat, raw'),
  ('beef rump steak',       'Beef, rump steak, lean, raw'),
  ('beef scotch fillet',    'Beef, steak, boneless, scotch fillet, lean, raw'),
  ('beef stir-fry strips',  'Beef, stir-fry strips, lean, raw'),
  ('beef chuck',            'Beef, casserole meat, boneless, chuck, lean, raw'),
  ('beef sausages',         'Sausage, beef, raw'),
  ('kangaroo steak',        'Kangaroo, rump, raw'),
  ('lamb leg',              'Lamb, leg roast, lean, raw'),
  ('lamb steak',            'Lamb, steak, boneless, lean, raw'),
  ('lamb mince',            'Lamb, mince, raw'),
  ('diced lamb',            'Lamb, diced, lean, raw'),
  ('pork fillet',           'Pork, fillet, lean, raw'),
  ('pork loin chop',        'Pork, loin chop, lean, raw'),
  ('pork mince',            'Pork, mince, untrimmed, raw'),
  ('pork belly',            'Pork, belly, rind removed, raw'),
  ('bacon',                 'Bacon, middle rasher, untrimmed, raw'),
  ('ham',                   'Ham, leg, lean'),
  ('chorizo',               'Sausage, chorizo, uncooked'),

  -- fish and seafood
  ('salmon fillet',         'Salmon, Atlantic, fillet, raw'),
  ('smoked salmon',         'Salmon, smoked, sliced'),
  ('barramundi fillet',     'Barramundi, aquacultured, fillet, raw'),
  ('snapper fillet',        'Snapper, fillet, raw'),
  ('fresh tuna steak',      'Tuna, yellowfin, fillet, raw'),
  ('canned tuna in springwater', 'Tuna, unflavoured, canned in water, drained'),
  ('prawns',                'Prawn, flesh, raw (green)'),
  ('squid',                 'Squid or calamari, raw'),

  -- eggs and dairy
  ('eggs',                  'Egg, chicken, whole, raw'),
  ('egg whites',            'Egg, chicken, white (albumen), raw'),
  ('milk',                  'Milk, cow, fluid, regular fat (~3.5%)'),
  ('skim milk',             'Milk, cow, fluid, skim (~0.15% fat)'),
  ('lactose-free milk',     'Milk, cow, fluid, lactose free, regular fat (~3.5%)'),
  ('natural yoghurt',       'Yoghurt, natural, regular fat (~3%)'),
  ('butter',                'Butter, plain, salted'),
  ('thickened cream',       'Cream, thickened, regular fat (~35%)'),
  ('sour cream',            'Cream, sour, regular fat'),
  ('cheddar cheese',        'Cheese, cheddar, natural, regular fat'),
  ('reduced-fat cheddar cheese', 'Cheese, cheddar, natural, reduced fat (~25%)'),
  ('mozzarella',            'Cheese, mozzarella'),
  ('bocconcini',            'Cheese, bocconcini'),
  ('parmesan',              'Cheese, parmesan, fresh, regular fat'),
  ('feta',                  'Cheese, fetta (feta)'),
  ('ricotta',               'Cheese, ricotta'),
  ('cottage cheese',        'Cheese, cottage'),
  ('cream cheese',          'Cheese, cream, plain'),
  ('halloumi',              'Cheese, haloumi (halloumi)'),
  ('whey protein powder',   'Protein powder, whey based, protein >70%, unfortified'),

  -- dairy-free milks, tofu, legumes
  ('soy milk',              'Soy beverage, regular fat (~3%), added Ca'),
  ('almond milk',           'Almond beverage, no added sugar, added Ca'),
  ('oat milk',              'Oat beverage, fluid, added Ca'),
  ('firm tofu',             'Tofu (soy bean curd), firm, as purchased'),
  ('canned chickpeas',      'Chickpea, canned, drained'),
  ('canned kidney beans',   'Bean, red kidney, canned, drained'),
  ('cooked lentils',        'Lentil, dried, boiled, drained'),
  ('dried red lentils',     'Lentil, red, hulled, dry'),
  ('dried green lentils',   'Lentil, green, hulled, dry'),
  ('dried split peas',      'Pea, split, dried'),
  ('hummus',                'Dip, hummus (hommus), commercial'),

  -- grains, pasta, noodles, bread
  ('white rice',            'Rice, white, uncooked'),
  ('brown rice',            'Rice, brown, uncooked'),
  ('quinoa',                'Quinoa, uncooked'),
  ('couscous',              'Couscous, uncooked'),
  ('bulgur',                'Bulgur, uncooked'),
  ('pearl barley',          'Barley, pearl, uncooked'),
  ('polenta',               'Cornmeal (polenta), uncooked'),
  ('rolled oats',           'Oats, rolled, uncooked'),
  ('dry pasta',             'Pasta, white wheat flour, dry'),
  ('dry wholemeal pasta',   'Pasta, wholemeal wheat flour, dry'),
  ('dry soba noodles',      'Noodle, soba, dry'),
  ('cooked rice noodles',   'Noodle, rice stick, boiled, drained'),
  ('cooked egg noodles',    'Noodle, wheat with egg, plain, boiled, no added fat'),
  ('fresh wheat noodles',   'Noodle, wheat, fresh, soaked, drained'),
  ('white bread',           'Bread, from white flour'),
  ('wholemeal bread',       'Bread, from wholemeal flour'),
  ('multigrain bread',      'Bread, mixed grain'),
  ('sourdough bread',       'Bread, from white flour, sour dough, commercial'),
  ('turkish bread',         'Bread, from white flour, Turkish'),
  ('pita bread',            'Bread, flat (pita or Lebanese), white, commercial'),
  ('naan bread',            'Bread, Naan, commercial'),
  ('wraps',                 'Bread, wrap, white, commercial'),
  ('corn tortillas',        'Bread, flat wrap or tortilla, corn, commercial'),
  ('english muffins',       'Muffin, English style, from white flour'),
  ('pizza base',            'Bread, pizza base, commercial'),
  ('soaked rice paper wrappers', 'Rice paper wrapper, soaked in water'),
  ('breadcrumbs',           'Breadcrumbs, white'),
  ('filo pastry',           'Pastry, filo, commercial, raw'),
  ('puff pastry',           'Pastry, puff, with butter, commercial, raw'),
  ('plain flour',           'Flour, wheat, white, plain'),
  ('self-raising flour',    'Flour, wheat, white, self-raising'),
  ('wholemeal flour',       'Flour, wheat, wholemeal, plain'),
  ('cornflour',             'Flour, cornflour, from maize & wheat starch'),
  ('muesli',                'Muesli, untoasted or natural style, added dried fruit, unfortified'),
  ('weet-bix',              'Breakfast cereal, whole wheat, biscuit, added vitamins & minerals (Sanitarium Weet Bix)'),

  -- vegetables
  ('brown onion',           'Onion, mature, brown skinned, peeled, raw'),
  ('red onion',             'Onion, mature, red skinned, raw'),
  ('spring onion',          'Onion, spring, fresh, raw'),
  ('leek',                  'Leek, fresh, raw'),
  ('garlic',                'Garlic, peeled, fresh, raw'),
  ('ginger',                'Ginger, peeled, fresh, raw'),
  ('red chilli',            'Chilli (chili), red, raw'),
  ('tomato',                'Tomato, common, raw'),
  ('cherry tomatoes',       'Tomato, cherry, raw'),
  ('tinned tomatoes',       'Tomato, whole, canned in tomato juice, undrained'),
  ('tomato passata',        'Tomato, puree, commercial'),
  ('tomato paste',          'Tomato, paste, with added salt'),
  ('sun-dried tomatoes',    'Tomato, sundried'),
  ('potato',                'Potato, pale skin, peeled, raw'),
  ('sweet potato',          'Sweet potato, orange flesh, peeled, fresh, raw'),
  ('pumpkin',               'Pumpkin, peeled, fresh, raw'),
  ('carrot',                'Carrot, mature, peeled, fresh, raw'),
  ('parsnip',               'Parsnip, peeled, fresh, raw'),
  ('beetroot',              'Beetroot, fresh, purple, peeled, raw'),
  ('zucchini',              'Zucchini, green skin, fresh, unpeeled, raw'),
  ('eggplant',              'Eggplant, unpeeled, fresh, raw'),
  ('red capsicum',          'Capsicum, red, fresh, raw'),
  ('green capsicum',        'Capsicum, green, fresh, raw'),
  ('cucumber',              'Cucumber, common, unpeeled, raw'),
  ('celery',                'Celery, fresh, raw'),
  ('fennel',                'Fennel, fresh, raw'),
  ('radish',                'Radish, red skinned, unpeeled, raw'),
  ('mushrooms',             'Mushroom, common, fresh, raw'),
  ('broccoli',              'Broccoli, fresh, raw'),
  ('cauliflower',           'Cauliflower, fresh, raw'),
  ('cabbage',               'Cabbage, white, raw'),
  ('red cabbage',           'Cabbage, red, raw'),
  ('brussels sprouts',      'Brussels sprout, fresh, raw'),
  ('bok choy',              'Bok choy, raw'),
  ('baby spinach',          'Spinach, baby, fresh, raw'),
  ('kale',                  'Kale, raw'),
  ('silverbeet',            'Silverbeet, fresh, raw'),
  ('rocket',                'Rocket, fresh, raw'),
  ('iceberg lettuce',       'Lettuce, iceberg, raw'),
  ('cos lettuce',           'Lettuce, cos, raw'),
  ('green beans',           'Bean, green, fresh, raw'),
  ('snow peas',             'Snow pea, fresh, raw'),
  ('cooked frozen peas',    'Pea, green, frozen, boiled, drained'),
  ('frozen corn kernels',   'Corn, kernels, purchased frozen, raw'),
  ('corn on the cob',       'Corn, fresh on cob, raw'),
  ('bean sprouts',          'Sprout, bean, fresh, raw'),
  ('asparagus',             'Asparagus, green, raw'),
  ('avocado',               'Avocado, hass, raw'),
  ('olives',                'Olive, green or black, drained'),
  ('capers',                'Capers, pickled, canned, drained'),
  ('gherkins',              'Gherkin, pickled, drained, commercial'),

  -- fruit
  ('banana',                'Banana, cavendish, peeled, raw'),
  ('apple',                 'Apple, red skin, unpeeled, raw'),
  ('pear',                  'Pear, green skin, unpeeled, raw'),
  ('orange',                'Orange, peeled, raw'),
  ('mango',                 'Mango, peeled, raw'),
  ('pineapple',             'Pineapple, peeled, raw'),
  ('kiwi fruit',            'Kiwifruit, green (hayward), peeled, raw'),
  ('strawberries',          'Strawberry, raw'),
  ('blueberries',           'Blueberry, raw'),
  ('raspberries',           'Raspberry, raw'),
  ('grapes',                'Grape, green, raw'),
  ('peach',                 'Peach, yellow, unpeeled, raw'),
  ('watermelon',            'Melon, watermelon, peeled, raw'),
  ('passionfruit',          'Passionfruit, raw'),
  ('lemon juice',           'Juice, lemon'),
  ('lime juice',            'Juice, lime'),
  ('dates',                 'Date, dried'),
  ('sultanas',              'Sultana'),
  ('dried apricots',        'Apricot, dried'),
  ('dried cranberries',     'Cranberry, dried, sweetened'),

  -- nuts and seeds
  ('almonds',               'Nut, almond, with skin, raw, unsalted'),
  ('almond meal',           'Nut, almond meal'),
  ('cashews',               'Nut, cashew, raw, unsalted'),
  ('walnuts',               'Nut, walnut, raw, unsalted'),
  ('pecans',                'Nut, pecan, raw, unsalted'),
  ('pistachios',            'Nut, pistachio, raw, unsalted'),
  ('pine nuts',             'Nut, pine, raw, unsalted'),
  ('peanuts',               'Nut, peanut, without skin, roasted, with oil, unsalted'),
  ('peanut butter',         'Peanut butter, smooth & crunchy, no added sugar or salt'),
  ('chia seeds',            'Seed, chia, dried'),
  ('pumpkin seeds',         'Seed, pumpkin, hulled & dried'),
  ('sunflower seeds',       'Seed, sunflower'),
  ('sesame seeds',          'Seed, sesame, unsalted'),
  ('tahini',                'Tahini, sesame seed pulp'),
  ('desiccated coconut',    'Coconut, grated & desiccated'),

  -- oils, sauces, stock
  ('olive oil',             'Oil, olive'),
  ('vegetable oil',         'Oil, vegetable'),
  ('sesame oil',            'Oil, sesame'),
  ('coconut milk',          'Coconut, milk, canned, regular fat'),
  ('light coconut milk',    'Coconut, milk, canned, reduced fat'),
  ('soy sauce',             'Sauce, soy, commercial'),
  ('fish sauce',            'Sauce, fish, commercial'),
  ('oyster sauce',          'Sauce, oyster, commercial'),
  ('hoisin sauce',          'Sauce, hoi sin (hoisin), commercial'),
  ('tomato sauce',          'Sauce, tomato, commercial'),
  ('tomato salsa',          'Sauce, salsa, tomato-based, commercial'),
  ('basil pesto',           'Sauce, pasta, basil pesto, commercial'),
  ('green curry paste',     'Paste, green curry, commercial'),
  ('soybean paste',         'Paste, soybean'),
  ('mayonnaise',            'Mayonnaise, traditional (>65% fat), commercial'),
  ('mustard',               'Mustard, cream style'),
  ('vinegar',               'Vinegar (except balsamic vinegar)'),
  ('balsamic vinegar',      'Vinegar, balsamic'),
  ('stock',                 'Stock, liquid, all flavours (except fish), prepared from commercial powder or cube'),
  ('mirin',                 'Mirin'),
  ('red wine',              'Wine, red'),
  ('white wine',            'Wine, white'),

  -- baking and sweet things
  ('honey',                 'Honey'),
  ('maple syrup',           'Syrup, maple, pure'),
  ('white sugar',           'Sugar, white, granulated or lump'),
  ('brown sugar',           'Sugar, brown'),
  ('dark chocolate',        'Chocolate, dark, high cocoa solids'),
  ('cocoa powder',          'Cocoa powder'),
  ('baking powder',         'Baking powder, dry powder'),
  ('vanilla extract',       'Vanilla bean extract'),

  -- herbs and spices
  ('fresh basil',           'Basil, green, fresh, raw'),
  ('fresh coriander',       'Coriander, fresh, raw'),
  ('fresh parsley',         'Parsley, curly, fresh, raw'),
  ('fresh mint',            'Mint, fresh, raw'),
  ('fresh dill',            'Dill, fresh, raw'),
  ('fresh thyme',           'Thyme, fresh, raw'),
  ('fresh rosemary',        'Rosemary, fresh, raw'),
  ('chives',                'Chives, raw'),
  ('dried oregano',         'Oregano, dried'),
  ('ground coriander',      'Coriander seed, dried, ground'),
  ('ground cumin',          'Cumin (cummin) seed, dried, ground'),
  ('ground turmeric',       'Turmeric, dried, ground'),
  ('ground ginger',         'Ginger, dried, ground'),
  ('ground cardamom',       'Cardamom seed, dried, ground'),
  ('ground nutmeg',         'Nutmeg, dried, ground'),
  ('cinnamon',              'Cinnamon, dried, ground'),
  ('paprika',               'Paprika, dry powder'),
  ('chilli powder',         'Chilli (chili), dried, ground'),
  ('curry powder',          'Curry powder');

-- Stop if any name doesn't match an FSANZ food exactly
do $$
declare
  v_missing text;
begin
  select string_agg(i.food_name, '; ') into v_missing
    from common_input i
   where not exists (select 1 from public.foods f where f.source = 'fsanz' and f.name = i.food_name);
  if v_missing is not null then
    raise exception 'These FSANZ names were not found: %', v_missing;
  end if;
end;
$$;

delete from public.common_ingredients;

insert into public.common_ingredients (name, food_id)
select i.name, f.food_id
  from common_input i
  join public.foods f on f.source = 'fsanz' and f.name = i.food_name;

commit;

select 'Common ingredients loaded: ' || count(*) as result from public.common_ingredients;
