// What the app sends to POST /generate-meals, and the checks on it.
//
// zod describes the expected shape once and then checks real data against it
// (like a table's column types and CHECK constraints, but for JSON).
// z.infer turns the schema into a TypeScript type, so the two never drift apart.

import { z } from "zod";

/** The food group tags from supabase/migrations/20261211100100_food_groups.sql. */
export const FOOD_GROUP_TAGS = [
  "dairy",
  "lactose",
  "gluten",
  "egg",
  "fish",
  "shellfish",
  "peanut",
  "tree_nut",
  "soy",
  "sesame",
  "meat",
  "red_meat",
  "poultry",
  "pork",
  "alcohol",
] as const;

/** The lowest floor in docs/calorie-logic.md (1,200 kcal). */
export const MIN_DAILY_KCAL = 1200;
/** A sanity ceiling: no real target in this app gets near it. */
export const MAX_DAILY_KCAL = 6000;

const shortText = z.string().trim().min(1).max(100);

export const GenerateMealsRequest = z
  .object({
    /** The day being planned, 'YYYY-MM-DD'. */
    plan_date: z.iso.date(),
    target: z.object({
      kcal: z.number().min(MIN_DAILY_KCAL).max(MAX_DAILY_KCAL),
      protein_g: z.number().min(0).max(500),
      fat_g: z.number().min(0).max(400),
      carbs_g: z.number().min(0).max(1000),
    }),
    meals_per_day: z.number().int().min(1).max(3),
    snacks_per_day: z.number().int().min(0).max(3),
    /** Pantry item names as the user typed them, e.g. "rolled oats". */
    pantry: z.array(shortText).min(1).max(150),
    preferences: z
      .object({
        cuisine_like: z.array(shortText).max(20).default([]),
        cuisine_dislike: z.array(shortText).max(20).default([]),
        exclude_food: z.array(shortText).max(50).default([]),
        exclude_group: z.array(z.enum(FOOD_GROUP_TAGS)).max(FOOD_GROUP_TAGS.length).default([]),
      })
      .default({ cuisine_like: [], cuisine_dislike: [], exclude_food: [], exclude_group: [] }),
  })
  // The macros must add up to the calories: 4 kcal per g of protein and carbs,
  // 9 per g of fat, within ±5% (docs/calorie-logic.md, section 7).
  .refine(
    (r) => {
      const fromMacros = 4 * r.target.protein_g + 9 * r.target.fat_g + 4 * r.target.carbs_g;
      return Math.abs(fromMacros - r.target.kcal) <= 0.05 * r.target.kcal;
    },
    { message: "4 × protein + 9 × fat + 4 × carbs must be within 5% of kcal", path: ["target"] },
  );

export type GenerateMealsRequest = z.infer<typeof GenerateMealsRequest>;
