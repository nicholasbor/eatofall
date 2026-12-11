# Product

<!-- impeccable:product-schema 1 -->

## Platform

android

## Users
Two people for now (the developer and their partner), each with their own profile, goal and pantry, installing the app by direct APK on Samsung phones. The app must grow to more users later without design changes: no layouts, copy or flows that assume exactly two people.

They open the app in the kitchen or while planning the day: check today's calorie and macro target, see today's meals, add what's in the fridge, and generate a day of meals from it.

## Product Purpose
EATOFALL turns body metrics and a goal into a safe daily calorie and macro target, then generates a day of meals from the ingredients in the user's pantry that hits that target. Knowing a calorie target is easy; turning the food you already have into meals that hit it, without manual tracking, is the hard part. Success is a day of meals the user actually cooks, within ±5% of their calorie target.

## Positioning
Meals are built from the user's own pantry, and every calorie and macro number is calculated in code from Australian nutrition data (FSANZ, Open Food Facts), never estimated by the AI. Targets are kept inside a safe range by hard blocks, not warnings.

## Operating Context
- Phone in one hand, often in the kitchen; quick glances between tasks.
- Australian supermarket products (Woolworths, Coles); Australian English in UI text.
- Metric by default, imperial for display only.
- Product docs live in `docs/` (product-spec.md, calorie-logic.md, recipe-generation.md).

## Capabilities and Constraints
- MVP screens: Sign in, Profile setup, Today, Pantry, Meal detail, Saved recipes, Settings (see `docs/product-spec.md`).
- Goal types: lose fat, body recomposition, maintenance.
- Unsafe goals and targets are blocked, with a realistic alternative suggested. Users must be 18+ and goal BMI ≥ 18.5. Blocking states must read as helpful guidance, not as errors to dismiss.
- Settings must include About / Data sources (FSANZ licence attribution).
- Stack: Expo (React Native) + TypeScript, Android only. All colours, fonts, spacing and radii come from `app/src/theme/`.
- Not a medical or clinical diet tool, and not a detailed food logger.

## Brand Commitments
- Name: EATOFALL (placeholder; may change).
- Feel: clean, concise, flowing. One main action per screen, consistent spacing, everything connected and nothing cluttered.
- Light and dark mode, both first-class, following the phone's system setting.

## Product Principles
1. The number you can trust: calories and macros are always calculated, clearly shown, and consistent across screens.
2. One clear next step on every screen.
3. Safety guides rather than scolds: blocks explain why and offer a safe option.
4. Built for a handful of people now, ready for more later.

## Accessibility & Inclusion
- Easy readability: body text 16sp or larger, nothing below 12sp, WCAG AA contrast (4.5:1) for all text in both themes (checked by `app/src/theme/contrast.test.ts`).
- Respect Android's font-size setting: never disable font scaling; layouts must survive 1.3× text.
- Touch targets at least 48×48 dp with 8 dp between them.
- Colour is never the only signal (macros are always labelled by name as well as colour).
- Honour the system "Remove animations" setting.
