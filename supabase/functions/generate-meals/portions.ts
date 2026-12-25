// What a sensible portion looks like. The macro fit (macroFit.ts) may change
// ingredient amounts, but only inside these limits, so a day never hits its
// target with half a cup of oil or a whole head of garlic.
//
// Each food gets a "kind" from its name and nutrition, and each kind has limits.

import { nameWords } from "../_shared/names.ts";
import type { Food } from "./types.ts";

export type FoodKind = "seasoning" | "sauce" | "fat" | "rich" | "sweet" | "creamy" | "dry" | "protein" | "other";

export interface PortionLimits {
  /** The most of it in one serving of one meal, in grams. */
  max_g: number;
  /** How far the fit may move the amount the recipe asked for (1 = unchanged). */
  min_factor: number;
  max_factor: number;
}

export const PORTION_LIMITS: Record<FoodKind, PortionLimits> = {
  // Garlic, herbs, spices: the taste depends on the amount, so it barely moves
  seasoning: { max_g: 15, min_factor: 0.8, max_factor: 1.2 },
  // Soy sauce, vinegar, pastes, lemon juice
  sauce: { max_g: 60, min_factor: 0.8, max_factor: 1.2 },
  // Oil, butter, mayonnaise: one Australian tablespoon is about 18 g
  fat: { max_g: 20, min_factor: 0.5, max_factor: 2 },
  // Nuts, seeds, nut butters, cheese, cream, chocolate, protein and cocoa powder
  rich: { max_g: 60, min_factor: 0.5, max_factor: 2 },
  // Sugar, honey, dried fruit, cornflour
  sweet: { max_g: 50, min_factor: 0.5, max_factor: 1.5 },
  // Avocado, coconut milk, ricotta
  creamy: { max_g: 200, min_factor: 0.5, max_factor: 1.5 },
  // Uncooked rice, pasta, oats, flour, bread, dried lentils
  dry: { max_g: 150, min_factor: 0.5, max_factor: 1.5 },
  // Meat, fish, eggs, tofu
  protein: { max_g: 300, min_factor: 0.5, max_factor: 1.5 },
  // Vegetables, fruit, milk, yoghurt, tinned beans, potatoes
  other: { max_g: 500, min_factor: 0.5, max_factor: 1.5 },
};

/** Dried spices, salt and pepper: a teaspoon or two at most. */
const SPICE_MAX_G = 6;
/** A meal bigger than this (one meal a day, say) may have bigger portions to match. */
const BIG_MEAL_KCAL = 900;

const SPICES =
  /^salt\b|\b(pepper, black|pepper, white|cinnamon|cumin|cummin|turmeric|cardamom|nutmeg|paprika|oregano|cloves?|fenugreek|coriander seed|curry powder|mustard powder|sage|baking powder|vanilla|spice|bicarb|yeast)\b/i;
const HERBS_AND_AROMATICS =
  /\b(garlic|ginger|basil|coriander|parsley|mint|dill|thyme|rosemary|chives?|chilli|chili|lemongrass|bay lea(f|ves)|herbs?)\b/i;
const SAUCES =
  /\b(sauce|vinegar|paste|mustard|juice, (lemon|lime)|(lemon|lime) juice|mirin|wine|capers|stock powder|gravy|chutney|relish)\b/i;
/** Pasta sauce and salsa are eaten by the ladle, and pesto is mostly oil and nuts. */
const NOT_A_SAUCE = /\b(pasta sauce|sauce, pasta|passata|pesto|salsa)\b/i;
const NOT_A_SEASONING =
  /\b(bread|tea|beer|ale|biscuit|sausage|cheese|chicken|beef|pork|lamb|fish|soup|capsicum|sauce|paste)\b/i;

function isSpice(food: Food): boolean {
  return SPICES.test(food.food_name) && !NOT_A_SEASONING.test(food.food_name);
}

export function foodKind(food: Food): FoodKind {
  const name = food.food_name;
  if (isSpice(food)) return "seasoning";
  if (HERBS_AND_AROMATICS.test(name) && !NOT_A_SEASONING.test(name)) return "seasoning";
  if (food.fat_g_per_100g >= 65 && food.protein_g_per_100g < 5) return "fat";
  if (SAUCES.test(name) && !NOT_A_SAUCE.test(name)) return "sauce";
  const animal = food.food_groups.some((g) => ["meat", "fish", "shellfish", "egg"].includes(g));
  // Animal foods, but not noodles made with a little egg
  if ((animal && food.protein_g_per_100g >= 10) || nameWords(name).includes("tofu")) return "protein";
  if (food.fat_g_per_100g >= 20 || (/\bpowder\b/i.test(name) && food.kcal_per_100g >= 100)) return "rich";
  if (food.carbs_g_per_100g >= 45 && food.protein_g_per_100g < 4.5) return "sweet";
  if (food.fat_g_per_100g >= 10 && food.carbs_g_per_100g < 10) return "creamy";
  if (food.kcal_per_100g >= 200) return "dry";
  return "other";
}

/** The limits for one food in a meal of `meal_kcal` calories per serving. */
export function portionLimits(food: Food, meal_kcal: number): PortionLimits {
  const kind = foodKind(food);
  const limits = PORTION_LIMITS[kind];
  const max_g = isSpice(food) ? SPICE_MAX_G : limits.max_g;
  return { ...limits, max_g: max_g * Math.max(1, meal_kcal / BIG_MEAL_KCAL) };
}
