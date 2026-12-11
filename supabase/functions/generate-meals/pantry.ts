// Works out which ingredients the AI may use: the pantry items we found in the
// nutrition database, minus anything the user excludes (CLAUDE.md rule 8).

import { containsTerm, normaliseName } from "./names.ts";
import type { Flag, Food, Ingredient, Preferences } from "./types.ts";

/** Always allowed, even when not in the pantry ("plus basics like salt, pepper, water"). */
export const BASICS = ["water", "salt", "black pepper"];

/**
 * Why an ingredient is excluded for this user, or null if it's fine.
 * Checks the food's group tags (e.g. 'lactose') and the user's excluded foods,
 * against both the name the user typed and the database's food name.
 */
export function exclusionReason(name: string, food: Food | null, prefs: Preferences): string | null {
  if (food) {
    const group = food.food_groups.find((g) => prefs.exclude_group.includes(g));
    if (group) return `contains ${group.replace("_", " ")}`;
  }
  for (const term of prefs.exclude_food) {
    if (containsTerm(name, term) || (food && containsTerm(food.food_name, term))) {
      return `you exclude "${term}"`;
    }
  }
  return null;
}

export interface Offer {
  /** What the AI may use, keyed by normalised name. */
  allowed: Map<string, Ingredient>;
  /** Pantry items left out, to show the user. */
  flags: Flag[];
}

/**
 * Builds the list of ingredients to offer the AI.
 * `matches` maps each name (pantry items and basics) to its food, or null
 * when the database had no confident match.
 */
export function buildOffer(
  pantry: string[],
  matches: Map<string, Food | null>,
  prefs: Preferences,
): Offer {
  const allowed = new Map<string, Ingredient>();
  const flags: Flag[] = [];

  const consider = (name: string, basic: boolean) => {
    const key = normaliseName(name);
    if (key === "" || allowed.has(key)) return; // skip blanks and duplicates
    const food = matches.get(name) ?? null;
    if (!food) {
      // No confident match: flag it rather than guess (docs/recipe-generation.md)
      if (!basic) flags.push({ name, reason: "no_match", detail: "Not found in the nutrition database" });
      return;
    }
    const why = exclusionReason(name, food, prefs);
    if (why) {
      if (!basic) flags.push({ name, reason: "excluded", detail: why });
      return;
    }
    allowed.set(key, { name, food, basic });
  };

  pantry.forEach((name) => consider(name, false));
  BASICS.forEach((name) => consider(name, true));
  return { allowed, flags };
}
