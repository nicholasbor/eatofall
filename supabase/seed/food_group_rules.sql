-- Food group rules: which foods get which tag. Safe to run again: it replaces
-- all rules and overrides, then re-tags every food.
--
-- How a rule reads: tag the food if its FSANZ classification matches
-- classification_pattern AND its name matches name_pattern, UNLESS the name
-- matches exclude_name_pattern. Patterns are case-insensitive regular
-- expressions; \m and \M mean start and end of a word.
-- Classification codes: the first 2 digits are the FSANZ major food group
-- (14 fats & oils, 15 fish & seafood, 17 eggs, 18 meat, 19 dairy, 22 nuts &
-- seeds, 29 alcohol...), the 3rd digit the sub-group (152 = shellfish).
--
-- The rules lean towards tagging: a wrongly tagged food just isn't offered,
-- while a missed tag could put an excluded food in a recipe.
-- Lactose is mostly worked out from FSANZ's measured lactose figure, and any
-- food with lactose is also dairy; see refresh_food_tags() in
-- migrations/20261211100100_food_groups.sql.

begin;

delete from public.food_group_rules;
delete from public.food_group_overrides;

insert into public.food_group_rules (tag, classification_pattern, name_pattern, exclude_name_pattern, note) values
  -- dairy -------------------------------------------------------------------
  ('dairy', '^19', null, 'human|non-dairy|imitation', 'Milk products group'),
  ('dairy', '^14[12]', null, null, 'Butter, ghee, dairy blends'),
  ('dairy', null,
   '\m(milk|cheese|cheesy|butter|ghee|cream|creamy|yoghurt|yogurt|whey|custard|buttermilk|parmesan|mozzarella|fett?a|ricotta|haloumi|halloumi|paneer|casein|latte|cappuccino|flat white|milo|tim tam|caramels?|white sauce|lasagne|pizza|quiche|scones?|pancakes?|pikelets?)\M',
   '\m(coconut|peanut butter|nut butter|almond butter|cocoa butter|cream of tartar|non-dairy|dairy alternative|soy based|almond based|coconut based|oat based|almond beverage|soy beverage|rice beverage|oat beverage|human|no added milk|without milk|excluding cheese|custard apple|pizza base)|^bean, butter|^mustard|cream cracker|ice confection, stick or tub, fruit',
   'Foods named after or usually made with dairy'),

  -- lactose (foods with no measured lactose figure; see refresh_food_tags) ----
  ('lactose', '^19', null, 'human|non-dairy|imitation', 'Milk products with no lactose figure'),

  -- gluten ------------------------------------------------------------------
  ('gluten', '^125', null, 'gluten[ -]free', 'Breakfast cereals: most contain wheat, oats or barley malt'),
  ('gluten', '^13', null, 'gluten[ -]free|rice cracker', 'Cereal-based products: biscuits, cakes, pastry, pizza'),
  ('gluten', null,
   '\m(wheat|wholemeal|triticale|flour|bread|breadcrumbs?|pasta|spaghetti|macaroni|lasagne|noodles?|couscous|semolina|barley|rye|spelt|oats?|oatmeal|porridge|muesli|bran|biscuits?|cakes?|cupcakes?|muffins?|scones?|pastry|pastries|pies?|pizza|crumbed|battered|crackers?|crispbread|buns?|rolls?|croissants?|doughnuts?|pancakes?|pikelets?|naan|damper|wraps?|tortillas?|malt|beer|seitan|freekeh|bulg[hu]+r|burghul|schnitzels?|nuggets?|sausages?|frankfurts?|rissoles?|meatballs?|soy sauce|stock|gravy|soup|tim tam|wafers?|brownies?|slices?|pudding|dumplings?|spring rolls?|taco seasoning|extruded|pretzels?|vegemite|marmite)\M',
   'gluten[ -]free|rice noodle|noodle, rice|rice cracker|flour, (rice|arrowroot|chickpea|besan|soy|soya|potato|almond|coconut|hemp|buckwheat|tapioca)|flour, cornflour, from maize starch|taco shell|cube roll|golden nugget|rice malt|rice bran|ginger beer|cream of tartar|baking (powder|soda)|^sauce, pasta|^sauce, tomato|sausage, vege',
   'Wheat, barley, rye, oats, and foods usually made from them'),
  ('gluten', null, '^sauce, soy', null, 'Soy sauce is brewed with wheat'),
  ('gluten', null, ', coated\M', null, 'Coated (crumbed) chicken and fish'),

  -- egg ---------------------------------------------------------------------
  ('egg', '^17', null, null, 'Eggs group'),
  ('egg', null,
   '\m(eggs?|mayonnaise|aioli|meringue|custard|pavlova|quiche|frittata|omelette|pancake|pikelet|cakes?|cupcake|muffin|brownie|doughnut|tart|tiramisu|mousse|scones?|egg noodle|carbonara|hollandaise|thousand island|tartare|caesar)\M',
   'eggplant|egg[ -]free|vegan|custard apple|corn cake|rice cake|english style', 'Eggs and foods usually made with egg'),

  -- fish and shellfish -----------------------------------------------------
  ('fish', '^15[1345]', null, 'shrimp|prawn|crab|lobster', 'Fin fish groups'),
  ('fish', null, '\m(fish|anchov|salmon|tuna|sardine|worcestershire|caesar)', 'except fish|shellfish|fish alternative', 'Fish sauce and other foods made with fish'),
  ('shellfish', '^152', null, null, 'Crustaceans and molluscs'),
  ('shellfish', null,
   '\m(prawns?|shrimp|crabs?|lobster|crayfish|yabby|bugs?|mussels?|oysters?|scallops?|clams?|pipi|squid|calamari|octopus|abalone|cuttlefish|seafood)\M',
   '^mushroom|mushroom, oyster', 'Shellfish, shrimp paste, oyster sauce'),

  -- nuts, seeds, soy -------------------------------------------------------
  ('peanut', null, '\mpeanuts?|satay', null, 'Peanuts, including peanut oil'),
  ('tree_nut', '^222', null, 'peanut|coconut', 'Nuts group (not peanuts or coconut)'),
  ('tree_nut', null,
   '\m(almonds?|cashews?|walnuts?|pecans?|hazelnuts?|macadamias?|pistachios?|brazil nut|pine nuts?|chestnuts?|praline|marzipan|nougat|pesto|nuts)\M',
   'coconut|peanut|^nut, peanut|water chestnut|nutmeg|without nuts', 'Tree nuts and foods made with them'),
  ('soy', null, '\m(soy|soya|soybeans?|tofu|tempeh|edamame|miso)', null, 'Soy beans and soy products'),
  ('sesame', null, '\m(sesame|tahini|hummus|hommus|halva|dukkah)', null, 'Sesame seeds, tahini, hummus'),

  -- meat --------------------------------------------------------------------
  ('meat', '^18|^33', null, null, 'Meat, poultry and game groups, crocodile'),
  ('meat', null,
   '\m(beef|lamb|mutton|pork|ham|bacon|chicken|turkey|duck|veal|kangaroo|venison|goat|rabbit|crocodile|salami|sausages?|frankfurts?|mettwurst|meat|meatballs?|mince|prosciutto|chorizo|pepperoni|bolognese|gelatine|dripping|lard|stock)\M',
   '^egg|meat alternative|vege|vegetarian|vegan|plant[ -]based|mycoprotein|egg, chicken|goat, soft|goat, firm|cheese, goat|yoghurt|milk, goat|^sauce, (simmer for|butter) chicken',
   'Meat, and foods made with meat (including gelatine, stock, dripping)'),
  ('red_meat', '^181', null, null, 'Beef, lamb, pork, veal'),
  ('red_meat', null,
   '\m(beef|lamb|mutton|veal|pork|ham|bacon|kangaroo|venison|goat|buffalo|camel|steak|spam|salami|frankfurts?|mettwurst|prosciutto|chorizo|pepperoni|bolognese|dripping|lard)\M',
   'goat, soft|goat, firm|cheese, goat|yoghurt|milk, goat|vege|vegetarian|meat alternative|^(tuna|salmon|fish)', 'Red meat, and foods made with it'),
  ('poultry', '^183', null, null, 'Poultry group'),
  ('poultry', null, '\m(chicken|turkey|duck|quail|goose|poultry)', '^egg|egg, chicken|vege|meat alternative|^sauce, (simmer for|butter) chicken', 'Poultry, and foods made with it'),
  ('pork', null, '\m(pork|ham|bacon|prosciutto|salami|chorizo|pancetta|frankfurts?|mettwurst|pepperoni|lard|spam)\M', 'vege|meat alternative', 'Pork, and foods made with it'),

  -- alcohol -----------------------------------------------------------------
  ('alcohol', '^29', null, null, 'Alcoholic drinks group, including mirin');

-- Single-food corrections, by FSANZ Public Food Key
insert into public.food_group_overrides (source_key, tag, action, note) values
  ('F007384', 'lactose', 'remove', 'Potato, sebago, boiled: FSANZ lists 0.6 g lactose; potatoes have none'),
  ('F007384', 'dairy',   'remove', 'Potato, sebago, boiled: as above'),
  -- Sauces and pastes whose FSANZ name doesn't say what is in them. Tagged by
  -- what the usual supermarket versions contain.
  ('F008029', 'dairy',     'add', 'Basil pesto: made with parmesan or similar'),
  ('F006469', 'fish',      'add', 'Green curry paste: usually has fish sauce'),
  ('F006469', 'shellfish', 'add', 'Green curry paste: usually has shrimp paste'),
  ('F008008', 'soy',       'add', 'Hoisin sauce: made from soybeans'),
  ('F008008', 'gluten',    'add', 'Hoisin sauce: usually has wheat'),
  ('F008008', 'sesame',    'add', 'Hoisin sauce: usually has sesame'),
  ('F005702', 'gluten',    'add', 'Soybean paste: often fermented with wheat or barley'),
  ('F002921', 'soy',       'add', 'Dark chocolate: usually has soy lecithin');

select public.refresh_food_tags() as foods_retagged;

commit;
