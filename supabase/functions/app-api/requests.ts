// The shapes the app may send, checked with zod before anything reaches the database.

import { z } from "zod";
import { FOOD_GROUP_TAGS } from "../_shared/foodGroups.ts";

const shortText = z.string().trim().min(1).max(100);
const isoDate = z.iso.date();
const units = z.enum(["metric", "imperial"]);

/** Matches the Profile type in _shared/logic/profile.ts. */
export const ProfileBody = z.object({
  /** The user's own calendar date. */
  today: isoDate,
  profile: z.object({
    units,
    sex: z.enum(["male", "female"]),
    birth_date: isoDate,
    height_cm: z.number(),
    weight_kg: z.number(),
    activity: z.enum(["sedentary", "light", "moderate", "very"]),
    goal: z.object({
      type: z.enum(["lose_fat", "recomposition", "maintenance"]),
      goal_weight_kg: z.number().optional(),
      goal_date: isoDate.optional(),
    }),
    custom_macros: z
      .object({
        protein_g: z.number().min(0).max(500),
        fat_g: z.number().min(0).max(400),
        carbs_g: z.number().min(0).max(1000),
      })
      .nullish(),
  }),
});

/** Weights outside this are typing mistakes; the weight_log table has the same limits. */
export const WeightBody = z.object({
  /** The user's own calendar date. */
  today: isoDate,
  weight_kg: z.number().min(30).max(300),
});

export const SettingsBody = z.object({
  units: units.optional(),
  meals_per_day: z.number().int().min(1).max(3).optional(),
  snacks_per_day: z.number().int().min(0).max(3).optional(),
});

/** Same limits as generate-meals/request.ts, which reads these back. */
export const PreferencesBody = z.object({
  cuisine_like: z.array(shortText).max(20),
  cuisine_dislike: z.array(shortText).max(20),
  exclude_food: z.array(shortText).max(50),
  exclude_group: z.array(z.enum(FOOD_GROUP_TAGS)).max(FOOD_GROUP_TAGS.length),
});

export const PantryBody = z.object({ food_id: z.number().int().positive(), name: shortText });

export const MarkBody = z.object({ liked: z.boolean(), saved: z.boolean() });

export const IsoDate = isoDate;
