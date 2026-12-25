# Recipe generation and nutrition data

The AI writes the recipes. Our code checks them and does all the calorie maths: the model's own calorie numbers are never shown to the user.

## Flow for "Generate today's meals"

1. The app asks `POST /generate-meals` for a date, saying where the ingredients come from (the pantry, or any common ingredient) and, if the user typed something, what they feel like eating. The backend loads the user's profile, preferences, those ingredients and number of meals and snacks, and works out the target itself (an unsafe goal is refused).
2. Before any AI call, the backend checks that the ingredients can reach the target at all (`feasibility.ts`). If no amounts of them could, it stops and says which kind of food to add.
3. The backend first fills slots from the user's saved and liked recipes that fit the ingredients. If the user said what they feel like eating, this step is skipped. Saved recipes need no AI call: code rescales them to the target. A recipe eaten that day or in the 2 days before is skipped. The AI is also told the names of the meals planned that day and in the 2 days before, from every plan made, and asked for clearly different ones. If a day built with saved recipes can't hit the target, it starts again without them.
4. Any remaining slots go to the LLM (Haiku tier) as JSON, with every ingredient in grams and only the ingredients from step 1 allowed (plus basics like salt, pepper, water). Excluded ingredients and groups are never offered; liked cuisines are favoured, disliked ones avoided.
5. The backend validates the JSON. A meal that is malformed, uses ingredients the user doesn't have, contains an excluded ingredient, or whose steps mention a food that isn't in its ingredients (`steps.ts`) is asked for again. The good meals are kept. Ingredient amounts are taken out of the steps, because the next steps change them.
6. Each ingredient is matched to a row in the nutrition database, and real calories and macros are calculated.
7. Portions are scaled so the day lands within ±5% of the calorie target and within ±5% of each macro (hard). If a macro is still off, only the meals doing the most harm (at most half the day) are written again, with guides that say what the rest of the day still needs. Older versions of a meal are kept and the closest combination wins. After 3 AI calls the day is refused, and the user is told what was off in plain words.
8. The backend returns the meals with calculated nutrition per serving.

## Request

`POST /generate-meals` needs a signed-in user (`Authorization: Bearer <JWT>`). The body:

```json
{ "plan_date": "2026-12-22", "source": "any", "ideas": "tacos for dinner" }
```

- `plan_date`: the user's own today.
- `source`: `pantry` (the default) or `any`, see "Planning without the pantry" below.
- `ideas`: what the user feels like eating, up to 200 characters; empty by default. It works with either source. It only steers the AI: every check still applies, so it can't bring in an excluded food or change the target.
- `swap` (optional): `{ plan_id, slot, position }`, the one meal to replace. The other meals keep their recipes and amounts; the new one is sized to what they leave of the day's target, and the whole day must still pass every check. Refused before the AI is called when the plan has changed since the app loaded it (409 `plan_changed`), when the other meals leave no room (`no_room`), or when one of them has a food the user now excludes (`kept_meal_excluded`).
- `batch_friendly` (optional): asks the AI for lunches and dinners that store and reheat well. Saved recipes aren't reused for it.

Batch portions set aside for the day are kept as they are, and only the other slots are planned, sized to what the portions leave. If the portions leave no room, or fill every slot but miss the target, the request is refused before the AI is called (`no_room`).

Answers: 200 with the plan (`plan_id`, `meals` with ingredients, steps and nutrition per serving, `totals`, `deviation`, `flags` for pantry items left out); 400 bad request (`wrong_date` if the phone's date is wrong); 422 when no plan can be made (`no_profile`, `target_blocked`, `empty_pantry`, `pantry_short` when the ingredients can't reach the target, or `generation_failed`, each with a `message` for the user); 429 over the daily limit.

## Planning without the pantry

With `source: "any"`, the AI is offered the `common_ingredients` table (about 230 everyday supermarket foods) instead of the pantry. Everything after that is the same: exclusions, recipe checks, scaling and the ±5% limits.

It is a fixed list because every ingredient needs the right food behind it for its calories and food group tags. Letting the AI use any name and guessing the food afterwards was tested on about 200 names and rejected: too many had no confident match (tempeh, garam masala, black beans), and some were confidently wrong ("olives" matched olive oil, "white fish" matched battered fish).

To add an ingredient, add a line to `supabase/seed/common_ingredients.sql` and run the file again. Check its food group tags first; sauces often need an override in `seed/food_group_rules.sql`, because their FSANZ name doesn't say what's in them.

## JSON contract

```json
{
  "meals": [
    {
      "slot": "breakfast",
      "name": "Greek yoghurt oats with banana",
      "cuisine": "Australian",
      "servings": 1,
      "ingredients": [
        { "name": "rolled oats", "grams": 50 },
        { "name": "greek yoghurt, plain", "grams": 150 },
        { "name": "banana", "grams": 100 }
      ],
      "steps": ["Mix oats and yoghurt", "Top with sliced banana"],
      "prep_minutes": 5
    }
  ]
}
```

Validate with a schema (e.g. zod) before using it.

## Portion scaling

Scale each meal by `target ÷ calculated calories`, round to sensible amounts (5 g steps, whole eggs), and recalculate. Scaling changes every ingredient together, so the dish stays the same. If a meal needs scaling beyond 0.4×–2.5×, regenerate it instead.

How it works (`supabase/functions/generate-meals/`):

1. The day is split into slot targets (breakfast 25, lunch 30, dinner 35, snack 10, normalised to the chosen slots) and each meal is scaled to its slot.
2. `macroFit.ts` gives every ingredient (not salt, pepper or water) its own amount, chosen by least squares so the day's calories, protein, fat and carbs land near target. A meal's own size matters less, so meals may end up a little bigger or smaller than their share.
3. Amounts are rounded, then moved one step at a time (5 g, or one egg) while that brings the day closer, because rounding alone can push a good day out.

`portions.ts` keeps amounts sensible. Each food has a kind with limits per serving, and a limit on how far the fit may move it from the recipe's amount:

| Kind | Most per serving | May change by |
| --- | --- | --- |
| Garlic, ginger, herbs | 15 g | ±20% |
| Dried spices, salt, pepper | 6 g | ±20% (salt and pepper are left alone) |
| Soy sauce, vinegar, pastes | 60 g | ±20% |
| Oil, butter, mayonnaise | 20 g (a tablespoon) | 0.5×–2× |
| Nuts, seeds, cheese, chocolate | 60 g | 0.5×–2× |
| Sugar, honey, dried fruit | 50 g | 0.5×–1.5× |
| Avocado, coconut milk, ricotta | 200 g | 0.5×–1.5× |
| Uncooked rice, pasta, oats, bread | 150 g | 0.5×–1.5× |
| Meat, fish, eggs, tofu | 300 g | 0.5×–1.5× |
| Everything else | 500 g | 0.5×–1.5× |

Meals over 900 kcal may go over these in proportion.

### Measuring it

`tests/data/days.ts` holds 47 made-up days with real foods and the imperfect amounts a small AI model writes. `deno run tests/data/runDays.ts` (in the `generate-meals` folder) shows how each one ends, and a unit test fails if fewer than 90% of the reachable days pass. Never edit the days to raise that number. The AI's answers are scripted, so this measures our code, not how well the real model follows the prompt.

## Servings

Every recipe stores its number of servings. When the user changes servings, ingredient amounts scale linearly and nutrition stays per serving. The day's plan counts one serving per person.

## Cost controls

- Fixed system prompt (cacheable)
- About 10 generations per user per day (rate limit in the Edge Function, counted from `meal_plans`)
- Monthly spend cap set in the Claude Console

## Nutrition data sources

| Source | Covers | How we use it | Cost |
| --- | --- | --- | --- |
| FSANZ Australian Food Composition Database | Generic foods ("chicken breast, raw", "rolled oats") | Downloaded once, loaded into a Postgres table by an import script | Free |
| Open Food Facts | About 65,000 packaged products sold in Australia (Woolworths, Coles, Aldi, brands), by name or barcode | The daily export is filtered by `scripts/import-off` and loaded into the same `foods` table | Free |

### Packaged products

Anyone can edit Open Food Facts, so the import is picky (`scripts/import-off/products.ts`):

- Energy, protein, fat and carbs must all be there, and the energy must be within 20% (or 40 kJ) of what the macros give. This catches kcal typed as kJ. Entries where everything is wrong by the same amount still get through, so the app shows kcal per 100 g to compare with the packet.
- Food group tags come from the name, categories, ingredient list and allergens (`tags.ts`). They lean towards tagging, and "may contain" counts. Checked against the allergens people entered separately, the word rules alone found 91–99% of them, and both are used.
- Only about 1 in 5 products has an ingredient list we can read. Without one we can't know what is in the product, so **anyone with an excluded food or group never gets it in a recipe**; Today says why. Someone with no exclusions can use every product.
- Name guessing (`match_ingredient`) skips packaged products: only the user can pick one, by name or barcode.
- Values are per 100 g, or per 100 mL for drinks, which we treat as grams.

## Ingredient matching (the hardest part)

- Normalise names: lower case, strip brand words, singularise ("2 chicken thighs" → "chicken thigh")
- Fuzzy search in Postgres (the `pg_trgm` trigram extension), preferring raw or uncooked entries
- An alias table for common names ("mince" → "beef, mince, regular fat, raw")
- Unit conversion table for non-gram amounts (1 egg ≈ 50 g, 1 cup cooked rice ≈ 185 g)
- Food group tags (e.g. `lactose`) on `foods` so group exclusions can be enforced
- No confident match → flag it to the user rather than guessing

## Licences (checked 10 Dec 2026)

FSANZ licenses the Australian Food Composition Database under a licence based on CC BY-SA 3.0 Australia. It allows reuse in an app and has no non-commercial restriction (https://www.foodstandards.gov.au/science-data/monitoringnutrients/afcd/datauserlicenceagreement). To comply, the app needs:

- An About / Data sources screen crediting FSANZ, naming the database, with a link
- A link to the licence, FSANZ's Limitation of Data statement, and a note that the data is Australian
- No FSANZ logo, and nothing implying FSANZ endorses the app
- Our edited food table, if ever shared publicly, released under the same licence (the app's own code is not affected)
- Open Food Facts data (Open Database License 1.0) credited on the About screen with links; a changed copy of that data, if ever shared publicly, must use the same licence
- Foods FSANZ doesn't have are typed in from USDA FoodData Central (`supabase/seed/extra_foods.sql`), which is public domain; credit it anyway

The licence page refers to an "additional term" it doesn't spell out; check with FSANZ before any public release.
