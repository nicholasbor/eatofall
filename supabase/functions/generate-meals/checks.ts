// Checks on the AI's recipes that a JSON schema can't express:
// only allowed ingredients, nothing excluded, sensible amounts.
// Any problem means the meal is rejected and asked for again.

import type { AiMeal } from "./recipeSchema.ts";
import { containsPhrase, containsTerm, normaliseName } from "../_shared/names.ts";
import { exclusionReason } from "../_shared/exclusion.ts";
import type { Offer } from "./pantry.ts";
import { stepProblems } from "./steps.ts";
import type { Food, Preferences, SlotTarget } from "./types.ts";

export const MAX_INGREDIENT_GRAMS = 2000;
export const MAX_SERVINGS = 12;

/** A recipe ingredient linked to its food, before scaling. */
export interface CheckedItem {
  name: string;
  food_id: number;
  food_name: string;
  food: Food;
  grams: number;
}

export type MealCheck =
  | { ok: true; items: CheckedItem[] }
  | { ok: false; problems: string[] };

/** Checks one AI meal against the allowed ingredients and the user's exclusions. */
export function checkMeal(meal: AiMeal, offer: Offer, prefs: Preferences): MealCheck {
  const problems: string[] = [];
  const items: CheckedItem[] = [];

  if (meal.name.trim() === "") problems.push("the meal has no name");
  if (!Number.isInteger(meal.servings) || meal.servings < 1 || meal.servings > MAX_SERVINGS) {
    problems.push(`servings must be a whole number from 1 to ${MAX_SERVINGS}`);
  }
  if (meal.steps.length === 0) problems.push("the meal has no steps");
  if (meal.ingredients.length === 0) problems.push("the meal has no ingredients");

  const seen = new Set<string>();
  for (const ing of meal.ingredients) {
    const key = normaliseName(ing.name);
    const allowed = offer.allowed.get(key);
    if (!allowed) {
      problems.push(`"${ing.name}" is not one of the allowed ingredients`);
      continue;
    }
    // Belt and braces: the offer already left out excluded foods, but rule 8
    // says to reject any recipe containing one, whatever happened before.
    const why = exclusionReason(ing.name, allowed.food, prefs);
    if (why) {
      problems.push(`"${ing.name}" is excluded (${why})`);
      continue;
    }
    if (!Number.isFinite(ing.grams) || ing.grams <= 0 || ing.grams > MAX_INGREDIENT_GRAMS) {
      problems.push(`"${ing.name}" has an impossible amount (${ing.grams} g)`);
      continue;
    }
    if (seen.has(key)) {
      problems.push(`"${ing.name}" is listed twice`);
      continue;
    }
    seen.add(key);
    items.push({
      name: allowed.name,
      food_id: allowed.food.food_id,
      food_name: allowed.food.food_name,
      food: allowed.food,
      grams: ing.grams,
    });
  }

  if (items.length > 0 && items.every((i) => offer.allowed.get(normaliseName(i.name))?.basic)) {
    problems.push("the meal only uses basics like salt and water");
  }
  problems.push(...nameProblems(meal, offer));
  // With an ingredient missing or rejected, the steps are bound to mention it: one problem is enough
  if (items.length === meal.ingredients.length) problems.push(...stepProblems(meal.steps, items, prefs));

  return problems.length > 0 ? { ok: false, problems } : { ok: true, items };
}

/**
 * The meal's name must not promise a pantry food the recipe doesn't use
 * ("Apple porridge" made with banana). Every pantry item, allowed or left
 * out, is looked for in the name ("oat milk" isn't in "Oats with milk"); it passes when an ingredient
 * contains it ("tomato" in the name, "tinned tomatoes" in the list).
 * Words that aren't pantry items ("porridge", "ragu") aren't checked.
 */
export function nameProblems(meal: AiMeal, offer: Offer): string[] {
  const pantryNames = [
    ...[...offer.allowed.values()].filter((i) => !i.basic).map((i) => i.name),
    ...offer.flags.map((f) => f.name),
  ];
  const problems: string[] = [];
  for (const food of pantryNames) {
    if (!containsPhrase(meal.name, food)) continue;
    if (meal.ingredients.some((ing) => containsTerm(ing.name, food))) continue;
    const msg = `the meal's name mentions "${food}" but the ingredients don't include it`;
    if (!problems.includes(msg)) problems.push(msg);
  }
  return problems;
}

/** "breakfast" or "snack 2": how slots are named in messages and maps. */
export function slotKey(t: { slot: string; position: number }): string {
  return t.slot === "snack" ? `snack ${t.position}` : t.slot;
}

/**
 * Pairs the AI's meals with the slots we asked for, in order: the first
 * snack the AI wrote goes to snack 1, the next to snack 2. Slots the AI
 * didn't fill come back in `missing`; extra meals are ignored.
 */
export function assignMeals(meals: AiMeal[], wanted: SlotTarget[]): {
  assigned: { target: SlotTarget; meal: AiMeal }[];
  missing: SlotTarget[];
} {
  const unused = [...meals];
  const assigned: { target: SlotTarget; meal: AiMeal }[] = [];
  const missing: SlotTarget[] = [];
  for (const target of wanted) {
    const i = unused.findIndex((m) => m.slot === target.slot);
    if (i === -1) {
      missing.push(target);
    } else {
      assigned.push({ target, meal: unused[i] });
      unused.splice(i, 1); // remove it so it isn't used twice
    }
  }
  return { assigned, missing };
}
