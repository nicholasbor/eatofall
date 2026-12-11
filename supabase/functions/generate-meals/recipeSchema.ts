// The JSON the AI must return (docs/recipe-generation.md, "JSON contract").
// The Claude API's structured outputs make the model follow this shape;
// checks.ts then checks what a schema can't (pantry only, exclusions, sizes).
// There are deliberately no calorie or macro fields: the AI never does the
// nutrition maths (CLAUDE.md rule 1).

import { z } from "zod";

export const AiIngredient = z.object({
  name: z.string().describe("Exactly one of the allowed ingredient names"),
  grams: z.number().describe("Raw weight in grams for the whole recipe"),
});

export const AiMeal = z.object({
  slot: z.enum(["breakfast", "lunch", "dinner", "snack"]),
  name: z.string(),
  cuisine: z.string(),
  // Plain numbers (not .int()): checks.ts checks for whole numbers, and
  // .int() would add noisy limits to the schema the model sees.
  servings: z.number().describe("Whole number of people the amounts feed, usually 1"),
  ingredients: z.array(AiIngredient),
  steps: z.array(z.string()),
  prep_minutes: z.number().describe("Total minutes to prepare and cook"),
});

export const AiPlan = z.object({
  meals: z.array(AiMeal),
});

export type AiIngredient = z.infer<typeof AiIngredient>;
export type AiMeal = z.infer<typeof AiMeal>;
export type AiPlan = z.infer<typeof AiPlan>;
