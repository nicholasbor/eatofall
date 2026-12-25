// Turns what the user has saved (profile, settings, preferences, pantry) into
// the input for plan.ts. This is where the safety rules are enforced on the
// backend: the target is worked out here, never taken from the app.

import { dailyTarget, type Profile } from "../_shared/logic/profile.ts";
import { GenerateMealsRequest, type Source } from "./request.ts";
import type { Preferences } from "./types.ts";

/** What get_account() returns. */
export interface Account {
  profile: Profile | null;
  settings: { meals_per_day: number; snacks_per_day: number };
  preferences: Preferences;
}

/** A food to cook with: a row from get_pantry() or common_ingredients(). */
export interface PantryItem {
  food_id: number;
  name: string;
}

/** What the user asked for this time, from the request body. */
export interface Wishes {
  source: Source;
  ideas: string;
}

export type InputResult =
  | { ok: true; request: GenerateMealsRequest }
  | { ok: false; error: "no_profile" | "target_blocked" | "empty_pantry"; message: string };

/** `pantry` is the user's pantry, or the common ingredients when `wishes.source` is "any". */
export function buildInput(
  account: Account,
  pantry: PantryItem[],
  planDate: string,
  wishes: Wishes = { source: "pantry", ideas: "" },
): InputResult {
  if (!account.profile) {
    return { ok: false, error: "no_profile", message: "Fill in your profile first." };
  }

  const blocked = {
    ok: false as const,
    error: "target_blocked" as const,
    message: "Your goal needs an update before meals can be planned. Check your profile.",
  };
  const target = dailyTarget(account.profile, planDate);
  if (!target.ok) return blocked;

  if (pantry.length === 0) {
    return { ok: false, error: "empty_pantry", message: "Add some food to your pantry first." };
  }

  const parsed = GenerateMealsRequest.safeParse({
    plan_date: planDate,
    target: { kcal: target.target_kcal, ...target.macros },
    min_kcal: target.details.range.min_target_kcal,
    ...account.settings,
    ...wishes,
    pantry: pantry.map((i) => i.name),
    preferences: account.preferences,
  });
  return parsed.success ? { ok: true, request: parsed.data } : blocked;
}
