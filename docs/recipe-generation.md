# Recipe generation and nutrition data

The AI writes the recipes. Our code checks them and does all the calorie maths: the model's own calorie numbers are never shown to the user.

## Flow for "Generate today's meals"

1. The app sends the pantry, daily calorie and macro targets, dietary preferences, and the user's chosen number of meals and snacks to `POST /generate-meals`.
2. The backend first fills slots from the user's saved and liked recipes that fit the pantry. These need no AI call: code rescales them to the target.
3. Any remaining slots go to the LLM (Haiku tier) as JSON, with every ingredient in grams and only pantry ingredients allowed (plus basics like salt, pepper, water). Excluded ingredients and groups are never offered; liked cuisines are favoured, disliked ones avoided.
4. The backend validates the JSON. If it's malformed, uses ingredients the user doesn't have, or contains an excluded ingredient, it retries once.
5. Each ingredient is matched to a row in the nutrition database, and real calories and macros are calculated.
6. Portions are scaled so the day lands within ±5% of the calorie target and about ±10% of each macro.
7. The backend returns the meals with calculated nutrition per serving.

## JSON contract (draft)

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
| Open Food Facts | Packaged Woolworths and Coles products, by barcode or name | Looked up on demand, results cached in our database | Free |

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
- Open Food Facts data credited under its own open database licence

The licence page refers to an "additional term" it doesn't spell out; check with FSANZ before any public release.
