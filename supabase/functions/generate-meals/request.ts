// What the app sends to POST /generate-meals, and the checks on the plan input
// the backend builds from the user's saved data.
//
// zod describes the expected shape once and then checks real data against it
// (like a table's column types and CHECK constraints, but for JSON).
// z.infer turns the schema into a TypeScript type, so the two never drift apart.

import { z } from "zod";
import { FOOD_GROUP_TAGS } from "../_shared/foodGroups.ts";

/** Where ingredients come from: the user's pantry, or any common supermarket food. */
export const Source = z.enum(["pantry", "any"]);
export type Source = z.infer<typeof Source>;

export const MAX_IDEAS_LENGTH = 200;
/** What the user feels like eating, in their own words. Kept to one line for the prompt. */
const Ideas = z.string().max(MAX_IDEAS_LENGTH).transform((text) => text.replace(/\s+/g, " ").trim());

/**
 * The body of the request: the day, and what the user wants to eat. The target,
 * pantry and preferences come from the database, so the app can't ask for an
 * unsafe target. An older app that sends only the day still works.
 */
export const GenerateMealsBody = z.object({
  /** The user's own calendar date, 'YYYY-MM-DD'. */
  plan_date: z.iso.date(),
  source: Source.default("pantry"),
  ideas: Ideas.default(""),
  /** Ask for meals that store and reheat well. */
  batch_friendly: z.boolean().default(false),
  /** Replace only this meal of the day's plan, and keep the others as they are. */
  swap: z.object({
    plan_id: z.number().int().positive(),
    slot: z.enum(["breakfast", "lunch", "dinner", "snack"]),
    position: z.number().int().min(1).max(9),
  }).optional(),
});

/** The lowest floor in docs/calorie-logic.md (1,200 kcal). */
export const MIN_DAILY_KCAL = 1200;
/** A sanity ceiling: no real target in this app gets near it. */
export const MAX_DAILY_KCAL = 6000;

const shortText = z.string().trim().min(1).max(100);

/** Everything plan.ts needs, checked once more before any AI call. */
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
    /** The user's safe minimum for a day. A plan below it is refused, even within 5% of the target. */
    min_kcal: z.number().min(0).max(MAX_DAILY_KCAL).default(0),
    meals_per_day: z.number().int().min(1).max(3),
    snacks_per_day: z.number().int().min(0).max(3),
    source: Source.default("pantry"),
    ideas: Ideas.default(""),
    /** Names of the foods to cook with, e.g. "rolled oats": the pantry, or the common ingredients. */
    pantry: z.array(shortText).min(1).max(400),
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
