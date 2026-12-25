// What a user never wants to be served (CLAUDE.md rule 8). Shared, so planning
// meals and batch cooking apply exactly the same rule.

import { containsTerm } from "./names.ts";

export interface Exclusions {
  exclude_food: string[];
  exclude_group: string[];
}

/** The parts of a food the rule looks at. */
export interface TaggedFood {
  food_name: string;
  food_groups: string[];
  packaged: boolean;
  ingredients_text: string | null;
}

/**
 * Why an ingredient is excluded for this user, or null if it's fine.
 * Checks the food's group tags (e.g. 'lactose') and the user's excluded foods,
 * against the name the user typed, the database's food name and, for a packaged
 * product, its ingredient list. A product with no ingredient list could contain
 * anything, so it is left out for anyone with an exclusion.
 */
export function exclusionReason(name: string, food: TaggedFood | null, prefs: Exclusions): string | null {
  if (food) {
    const group = food.food_groups.find((g) => prefs.exclude_group.includes(g));
    if (group) return `contains ${group.replace("_", " ")}`;
  }
  for (const term of prefs.exclude_food) {
    if (containsTerm(name, term) || (food && containsTerm(food.food_name, term))) {
      return `you exclude "${term}"`;
    }
    if (food?.ingredients_text && containsTerm(food.ingredients_text, term)) {
      return `its ingredients include "${term}"`;
    }
  }
  const hasExclusions = prefs.exclude_group.length > 0 || prefs.exclude_food.length > 0;
  if (food?.packaged && food.ingredients_text === null && hasExclusions) {
    return "no ingredient list, so your exclusions can’t be checked. Try the plain food instead";
  }
  return null;
}
