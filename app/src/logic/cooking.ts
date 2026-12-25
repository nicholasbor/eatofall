// Where you are up to with a recipe: ingredients ticked off, and the cooking step.

import type { Recipe } from '../api';

/** Recipes to remember on the phone. The oldest go first. */
export const MAX_REMEMBERED = 30;

export interface Cooking {
  /** food_id of each ingredient ticked "I have it". */
  have: number[];
  /** Set once cooking has started. */
  session: {
    step: number;
    servings: number;
    /** A copy, so cooking carries on if the kitchen has no internet. */
    recipe: Recipe;
  } | null;
  /** When it last changed, in milliseconds since 1970. */
  changed_at: number;
}

/** By recipe id. */
export type CookingRecord = Record<string, Cooking>;

export const NOT_STARTED: Cooking = { have: [], session: null, changed_at: 0 };

export function toggleHave(cooking: Cooking, food_id: number): Cooking {
  const have = cooking.have.includes(food_id)
    ? cooking.have.filter((id) => id !== food_id)
    : [...cooking.have, food_id];
  return { ...cooking, have };
}

/** Changes one recipe's entry (null forgets it) and drops the oldest if there are too many. */
export function withCooking(all: CookingRecord, recipe_id: number, cooking: Cooking | null, now: number): CookingRecord {
  const { [recipe_id]: _old, ...others } = all;
  const next: CookingRecord = cooking ? { ...others, [recipe_id]: { ...cooking, changed_at: now } } : others;
  const newestFirst = Object.entries(next).sort(([, a], [, b]) => b.changed_at - a.changed_at);
  return Object.fromEntries(newestFirst.slice(0, MAX_REMEMBERED));
}

/** 'All 6 ready' or '4 of 6 ready'. */
export function readyText(ready: number, total: number): string {
  return ready === total ? `All ${total} ready` : `${ready} of ${total} ready`;
}

/** The line above Start cooking, or null when everything is ticked. */
export function untickedText(ready: number, total: number): string | null {
  const left = total - ready;
  if (left <= 0) return null;
  return left === 1 ? '1 ingredient isn’t ticked yet.' : `${left} ingredients aren’t ticked yet.`;
}
