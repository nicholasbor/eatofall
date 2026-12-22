// Shared types for the generate-meals Edge Function.
// A TypeScript "type" describes the shape of an object, a bit like a
// PL/SQL record type: it exists only while compiling and costs nothing at run time.

export type Slot = "breakfast" | "lunch" | "dinner" | "snack";

/** Calories and macros: a day's target, a meal's share of it, or a total. */
export interface Macros {
  kcal: number;
  protein_g: number;
  fat_g: number;
  carbs_g: number;
}

/** One food from the nutrition database, values per 100 g. */
export interface Food {
  food_id: number;
  food_name: string;
  kcal_per_100g: number;
  protein_g_per_100g: number;
  fat_g_per_100g: number;
  carbs_g_per_100g: number;
  food_groups: string[];
  /** Weight of one whole item (one egg) when known, else null. */
  each_g: number | null;
  /** A supermarket product (Open Food Facts), not a plain food (FSANZ). */
  packaged: boolean;
  /** What's in a packaged product; null when we don't have its ingredient list. */
  ingredients_text: string | null;
}

/** A pantry item (or basic like salt) that the AI may use, with its matched food. */
export interface Ingredient {
  /** The name exactly as the user typed it; the AI must use this name. */
  name: string;
  food: Food;
  /** Salt, pepper, water: always allowed, even if not in the pantry. */
  basic: boolean;
}

export interface Preferences {
  cuisine_like: string[];
  cuisine_dislike: string[];
  exclude_food: string[];
  exclude_group: string[];
}

/** One meal or snack to fill, and the share of the day's target it should get. */
export interface SlotTarget extends Macros {
  slot: Slot;
  /** 1 for most slots; snack 1, snack 2... */
  position: number;
}

/** A recipe ingredient after matching: grams are for the whole recipe. */
export interface RecipeIngredient {
  name: string;
  food_id: number;
  food_name: string;
  grams: number;
}

/** A finished meal: the recipe after scaling, with nutrition our code worked out. */
export interface PlannedMeal {
  slot: Slot;
  position: number;
  name: string;
  cuisine: string | null;
  servings: number;
  ingredients: RecipeIngredient[];
  steps: string[];
  prep_minutes: number;
  /** Per serving. Calculated from the foods table, never from the AI. */
  nutrition: Macros;
  /** Set when this is a saved recipe used again: the recipe it came from. */
  origin_recipe_id: number | null;
}

/** A liked or saved recipe that may be used again without an AI call. */
export interface SavedRecipe {
  recipe_id: number;
  slot: Slot;
  name: string;
  cuisine: string | null;
  servings: number;
  ingredients: RecipeIngredient[];
  steps: string[];
  prep_minutes: number | null;
}

/** Something the user should know about, e.g. a pantry item we couldn't find. */
export interface Flag {
  name: string;
  reason: "no_match" | "excluded";
  detail: string;
}
