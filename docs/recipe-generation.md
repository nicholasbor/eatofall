# Recipe generation and nutrition data

The AI writes the recipes. Our code checks them and does all the calorie maths: the model's own calorie numbers are never shown to the user.

## Flow for "Generate today's meals"

1. The app asks `POST /generate-meals` for a date, saying where the ingredients come from (the pantry, or any common ingredient) and, if the user typed something, what they feel like eating. The backend loads the user's profile, preferences, those ingredients and number of meals and snacks, and works out the target itself (an unsafe goal is refused).
2. The backend first fills slots from the user's saved and liked recipes that fit the ingredients. If the user said what they feel like eating, this step is skipped. Saved recipes need no AI call: code rescales them to the target. A recipe eaten that day or in the 2 days before is skipped. If a day built with saved recipes can't hit the target, it starts again without them.
3. Any remaining slots go to the LLM (Haiku tier) as JSON, with every ingredient in grams and only the ingredients from step 1 allowed (plus basics like salt, pepper, water). Excluded ingredients and groups are never offered; liked cuisines are favoured, disliked ones avoided.
4. The backend validates the JSON. If it's malformed, uses ingredients the user doesn't have, or contains an excluded ingredient, it retries once.
5. Each ingredient is matched to a row in the nutrition database, and real calories and macros are calculated.
6. Portions are scaled so the day lands within ±5% of the calorie target and within ±5% of each macro (hard). A day still outside ±5% on a macro gets one more AI call, told which way it was off; then it is refused.
7. The backend returns the meals with calculated nutrition per serving.

## Request

`POST /generate-meals` needs a signed-in user (`Authorization: Bearer <JWT>`). The body:

```json
{ "plan_date": "2026-12-22", "source": "any", "ideas": "tacos for dinner" }
```

- `plan_date`: the user's own today.
- `source`: `pantry` (the default) or `any`, see "Planning without the pantry" below.
- `ideas`: what the user feels like eating, up to 200 characters; empty by default. It works with either source. It only steers the AI: every check still applies, so it can't bring in an excluded food or change the target.

Answers: 200 with the plan (`plan_id`, `meals` with ingredients, steps and nutrition per serving, `totals`, `deviation`, `flags` for pantry items left out); 400 bad request (`wrong_date` if the phone's date is wrong); 422 when no plan can be made (`no_profile`, `target_blocked`, `empty_pantry`, or `generation_failed` with `problems`); 429 over the daily limit.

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

Scale each meal by `target ÷ calculated calories`, round to sensible amounts (5 g steps, whole eggs), and recalculate. If a meal needs scaling beyond 0.5×–1.5×, regenerate it instead.

As built in M3 (`supabase/functions/generate-meals/`): the day is split into slot targets (breakfast 25, lunch 30, dinner 35, snack 10, normalised to the chosen slots); each meal is scaled to its slot; amounts under 10 g round to whole grams; then, if rounding pushed the day outside ±5%, all meals are rescaled together (up to 3 rounds). After calorie scaling, `macroFit.ts` gives every ingredient (not salt, pepper or water) its own multiplier between 0.5× and 1.5×, chosen by least squares so the day's protein, fat and carbs land near target while each meal keeps its calorie share; amounts are then rounded again. The fit aims as close to 0% as the 0.5×–1.5× limits and 5 g rounding allow. A day with any macro still more than ±5% off gets one more AI call (3 at most per request), then is refused. On the first live day (fat +18%, carbs −14%, protein −11%) this gives fat −2%, carbs −3%, protein −3%.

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
