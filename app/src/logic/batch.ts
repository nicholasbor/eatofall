// Batch cooking (docs/product-spec.md): which portions keep, and what to warn
// about. Food safety follows the NSW Food Authority's guidance on cooked food:
// 3 days in the fridge, 2 days for rice and pasta, longer only in the freezer.

import type { Batch, Recipe, Slot } from '../api';
import { formatAuDate } from './profileForm';
import { capitalise } from './recipes';
import { addDays, daysBetween, type IsoDate } from './target';
import { longDate } from './today';

/** Days cooked food keeps in the fridge. */
const FRIDGE_DAYS = 3;
const RICE_OR_PASTA_DAYS = 2;
/** A portion bigger than this share of the day leaves too little for the other meals. */
const MAX_SHARE_OF_DAY = 0.6;
/** Choose portions for this many days, starting on the day of cooking. */
const DAYS_AHEAD = 7;
/** The backend's limit for one batch. */
export const MAX_PORTIONS = 12;

export interface Portion {
  eat_on: IsoDate;
  slot: Slot;
}

const RICE_OR_PASTA =
  /\b(rice|risoni|pasta|spaghetti|macaroni|noodles?|lasagne|penne|fettuccine|linguine|tagliatelle|ravioli|tortellini|vermicelli|gnocchi)\b/i;
/** Foods made from rice that aren't cooked like rice: "rice vinegar", "Oil, rice bran". */
const NOT_COOKED_RICE =
  /\brice (wine|bran|vinegar|oil|flour|malt|syrup|milk|cakes?|crackers?|paper)\b|^(flour|oil|syrup|vinegar|biscuit|breakfast cereal)\b/i;

export function hasRiceOrPasta(recipe: Pick<Recipe, 'ingredients'>): boolean {
  return recipe.ingredients.some(({ name, food_name }) =>
    [name, food_name].some((text) => RICE_OR_PASTA.test(text) && !NOT_COOKED_RICE.test(text)),
  );
}

/** True when a portion would be eaten after the fridge days, so it has to be frozen. */
export function needsFreezing(recipe: Pick<Recipe, 'ingredients'>, cooked_on: IsoDate, eat_on: IsoDate): boolean {
  return daysBetween(cooked_on, eat_on) > (hasRiceOrPasta(recipe) ? RICE_OR_PASTA_DAYS : FRIDGE_DAYS);
}

/** 'Tuesday 29 December, lunch' */
export const portionLabel = (p: Portion): string => `${longDate(p.eat_on)}, ${p.slot}`;

/** What to know before cooking: portions to freeze, and a portion too big for the day. */
export function batchWarnings(
  recipe: Pick<Recipe, 'ingredients' | 'nutrition'>,
  cooked_on: IsoDate,
  portions: Portion[],
  target_kcal: number | null,
): string[] {
  const warnings: string[] = [];
  const freeze = portions.filter((p) => needsFreezing(recipe, cooked_on, p.eat_on));
  if (freeze.length > 0) {
    const keeps = hasRiceOrPasta(recipe)
      ? `Cooked rice and pasta keep for ${RICE_OR_PASTA_DAYS} days in the fridge.`
      : `Cooked food keeps for ${FRIDGE_DAYS} days in the fridge.`;
    const which = freeze.map(portionLabel).join('; ');
    warnings.push(`${keeps} Freeze ${freeze.length === 1 ? 'this portion' : 'these portions'} on the day you cook: ${which}.`);
  }
  if (target_kcal && recipe.nutrition.kcal > MAX_SHARE_OF_DAY * target_kcal) {
    const share = Math.round((recipe.nutrition.kcal / target_kcal) * 100);
    warnings.push(`One portion is ${share}% of your daily target, so it leaves little room for your other meals.`);
  }
  return warnings;
}

/** The line under a batch portion on the day it's eaten. */
export function portionNote(recipe: Pick<Recipe, 'ingredients'>, cooked_on: IsoDate, eat_on: IsoDate): string {
  const cooked = `Batch portion, cooked ${formatAuDate(cooked_on)}.`;
  return needsFreezing(recipe, cooked_on, eat_on) ? `${cooked} Eat it only if it was frozen.` : cooked;
}

/** The user's meals in a day, in order: which slots a portion can go to. */
export function slotsInDay(meals_per_day: number, snacks_per_day: number): Slot[] {
  const meals: Slot[] =
    meals_per_day <= 1 ? ['dinner'] : meals_per_day === 2 ? ['lunch', 'dinner'] : ['breakfast', 'lunch', 'dinner'];
  return snacks_per_day > 0 ? [...meals, 'snack'] : meals;
}

export interface DayChoice {
  date: IsoDate;
  /** Slots still free for a portion. */
  free: Slot[];
  /** Slots that already have a portion of another batch: "Lunch". */
  taken: string[];
}

/** The coming days, with the slots a new batch can use. */
export function dayChoices(today: IsoDate, slots: Slot[], batches: Batch[]): DayChoice[] {
  const used = new Set(batches.flatMap((b) => b.portions.map((p) => `${p.eat_on} ${p.slot}`)));
  // Array.from({ length: 7 }, (_, i) => ...) makes one entry for each of i = 0 to 6
  return Array.from({ length: DAYS_AHEAD }, (_, i) => {
    const date = addDays(today, i);
    const isTaken = (slot: Slot) => used.has(`${date} ${slot}`);
    return { date, free: slots.filter((s) => !isTaken(s)), taken: slots.filter(isTaken).map(capitalise) };
  });
}

/** The portions set aside for one day, each with the batch it comes from. */
export function portionsOn(batches: Batch[], date: IsoDate) {
  return batches.flatMap((batch) =>
    batch.portions.filter((p) => p.eat_on === date).map((p) => ({ ...p, batch })),
  );
}
