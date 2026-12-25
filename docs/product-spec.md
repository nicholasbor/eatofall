# Product spec

## Overview

EATOFALL (placeholder name) is an Android app (APK, installed on Samsung phones) that turns a person's body metrics and goal into a daily calorie target, then suggests recipes from the ingredients they already have that hit that target.

**Problem:** knowing your calorie target is easy. Turning the food in your kitchen into meals that hit it, without manual tracking, is the hard part.

**Goals**

- Work out a safe, personalised daily calorie and macro target from height, weight, age, sex, activity level, goal weight and timeframe
- Let the user enter the ingredients they have on hand
- Generate a day of meals from those ingredients whose real calories add up to the target
- Use nutrition values that match Australian supermarket products (Woolworths, Coles)
- Cost close to $0 a month to run for a small group

**Non-goals (for now)**

- Public release on the Google Play Store
- iOS version
- Detailed food logging or step and exercise tracking
- Medical or clinical diet advice

## Users and use cases

Two users for now, each with their own profile, goal and pantry, sharing the APK by direct install. The design should allow a few more users later without changes.

1. As a user, I enter my body metrics and goal once, and the app tells me my daily calorie target and how long the goal will realistically take.
2. As a user, I type in what's in my fridge and pantry, and the app gives me a day of meals that hits my target.
3. As a user, I can swap a single meal I don't like without regenerating the whole day.
4. As a user, I see calories and protein, carbs and fat for every meal and for the day.
5. As a user, I'm blocked from setting an unsafe goal, and the app suggests a realistic one.
6. As a user, I update my weight over time and my target adjusts.

## Features

| Feature | Phase | Notes |
| --- | --- | --- |
| Profile and body metrics | MVP | Height, weight, age, sex, activity level, goal weight, timeframe |
| Metric and imperial units | MVP | Metric by default; switch in Settings |
| Goal types | MVP | Lose fat, body recomposition, maintenance |
| Calorie target calculator | MVP | Runs on the phone, with safety guardrails |
| Macro targets | MVP | Default split from the goal; user can set their own protein, fat and carbs |
| Meals and snacks per day | MVP | Chosen by the user, e.g. 3 meals + 1 snack |
| Pantry input (typed) | MVP | One pantry per user; autocomplete from the nutrition database |
| Dietary preferences and exclusions | MVP | Liked and disliked cuisines; excluded ingredients and groups such as lactose |
| Generate a day of meals | MVP | Calories within ±5% of the target |
| Plan without the pantry | MVP | "Any ingredients" uses common supermarket foods instead of the pantry; exclusions still apply |
| Say what you feel like | MVP | Optional text, e.g. "tacos for dinner", that steers the recipes; works with or without the pantry |
| Per-meal nutrition breakdown | MVP | Calories, protein, carbs, fat, per serving |
| Configurable servings | MVP | Ingredients and nutrition scale with the servings chosen |
| Like and save recipes | MVP | Saved recipes are reused without an AI call |
| Sign-in | MVP | One account per user |
| Batch cooking | V2 | Assign portions to chosen days and meal slots, with food-safety warnings |
| Swap one meal | V2 | Regenerate a single meal, keep the rest |
| Weight log and target updates | V2 | Recalculate as weight changes |
| Packaged products and barcode scanning | MVP | Brought forward from V3 on 22 Dec 2026. Search by name or brand, or scan the packet; data from Open Food Facts |
| Shopping list | V3 | Missing ingredients for a chosen recipe |

## Screens and user flow

Seven screens for the MVP. A first-time user goes sign-in → profile → target → pantry → meals; after that the app opens on Today.

1. **Sign in:** email and password.
2. **Profile setup:** units, body metrics, activity level, goal type, goal weight and date. Shows the calculated target and blocks unsafe goals before saving.
3. **Today:** the planned calories and macros against the daily target, one bar split by meal, and today's meals (if any). To plan: a choice of "My pantry" or "Any ingredients", an optional "What do you feel like?" box and a "Generate today's meals" button. When a goal is reached or its date passes, it offers Maintenance. Today's meals and their recipes can be read offline.
4. **Pantry:** add ingredients and packaged products with autocomplete or by scanning a barcode, remove ones that run out.
5. **Meal detail:** ingredients to tick off as "I have it", steps, a servings selector, nutrition per serving, and like and save buttons. Ticks are a checklist kept on the phone; they never change the pantry, the amounts or the nutrition. "Start cooking" always works, and says how many ingredients aren't ticked.
   - **Cooking** (from Meal detail): one large step at a time with a progress bar, Back and Next, a list of all steps, and the amounts of the ingredients the step names. The screen stays awake. Leaving keeps the step, so the recipe offers "Resume cooking"; finishing clears the ticks and the step.
   - **Timers** (from a cooking step): "Start 12 min timer" when the step gives a time; for a range, the lower time. Any number run at once, also from different recipes, and stay visible on every cooking step. Each can be paused, cancelled or given more time. When one ends: sound, vibration and a "Time's up" message with +1, +3, +5 min, a custom time and Done, counted from the tap. A phone notification covers the times the app isn't open.
6. **Saved recipes:** liked and saved recipes, ready to reuse.
7. **Settings:** metric or imperial, meals and snacks per day, custom macro targets, dietary preferences, About / Data sources (required by the FSANZ licence).
8. **Weight log** (V2, from Settings): today's weigh-in, the new daily target, and past weigh-ins. A weigh-in always saves; if the goal is no longer safe at the new weight, meals can't be planned until the goal is changed.
9. **Batch cook and Batches** (V2): Batch cook opens from a recipe and assigns its portions to meals in the next 7 days, with the food safety warnings. Batches (from Settings) lists them and removes them.

## Dietary preferences

Preferences steer what the AI suggests; exclusions are hard rules that our code enforces.

| Preference | Example | How it's applied |
| --- | --- | --- |
| Liked cuisines | Japanese, Mexican | Favoured in the AI prompt |
| Disliked cuisines | French | Avoided in the AI prompt |
| Excluded ingredients | Milk, cream | Never sent as allowed ingredients; any recipe containing them is rejected in validation |
| Excluded groups | Lactose | Expands to every food tagged with that group (milk, cream, soft cheese, yoghurt, butter); lactose-free products stay allowed |

Exclusions also hide matching pantry items from generation. The app shows a note that it can't guarantee a recipe is free of an allergen, because packaged products and cross-contact are outside its control.

## Batch cooking (V2)

A user cooks one recipe once and assigns its portions to specific days and meal slots. Those slots are locked, and the rest of each day is planned around them.

1. From a recipe, the user taps **Batch cook** and picks the slots it covers, e.g. Lunch on Mon, Tue, Wed.
2. The recipe scales to that many portions; every portion has the same nutrition.
3. When a day is generated, locked batch portions stay put and only the remaining slots are filled, flexed so the day still lands within ±5% of the calorie target.
4. Food safety: the app warns when a portion is planned more than 3 days after cooking, or 2 days for rice and pasta dishes, and suggests freezing those portions instead (NSW Food Authority guidance: https://www.foodauthority.nsw.gov.au/node/23948).
5. A **Batch-friendly** option asks the AI for recipes that store and reheat well (curries, stews, bakes).
6. If one portion alone is more than about 60% of a day's target, the app warns that it will crowd out the other meals.

## Open questions

- [ ] Final app name (EATOFALL is the placeholder). Other ideas: Forkcast, Pantry Raid, Macro Polo, PantryFit
