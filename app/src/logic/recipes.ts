// Small helpers for showing recipes and foods.

/** 'rolled oats' → 'Rolled oats'. */
export function capitalise(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/**
 * The quiet line under a food in the search. Packaged products show their
 * calories, so you can check them against the packet; plain foods show the
 * database's full name when it says more than the everyday one.
 */
export function foodDetail(food: { name: string; food_name: string; packaged: boolean; kcal_per_100g: number }): string | null {
  if (food.packaged) return `Packaged, ${Math.round(food.kcal_per_100g)} kcal per 100 g`;
  return food.food_name === food.name ? null : food.food_name;
}

/** 'breakfast', 1 → 'Breakfast'; 'snack', 2 of 3 → 'Snack 2'. */
export function slotLabel(slot: string, position: number, snackCount: number): string {
  return slot === 'snack' && snackCount > 1 ? `Snack ${position}` : capitalise(slot);
}

export const MAX_SERVINGS = 12;

/**
 * An ingredient's amount for the servings chosen. Amounts scale in a straight
 * line; nutrition per serving stays the same (docs/recipe-generation.md).
 * Rounded to whole grams so 1 → 3 → 1 servings always gives the same number.
 */
export function gramsForServings(grams: number, recipeServings: number, servings: number): number {
  return Math.max(1, Math.round((grams * servings) / recipeServings));
}

/** 85 → '85 g', 1250 → '1.25 kg'. */
export function formatGrams(grams: number): string {
  return grams >= 1000 ? `${Number((grams / 1000).toFixed(2))} kg` : `${grams} g`;
}
