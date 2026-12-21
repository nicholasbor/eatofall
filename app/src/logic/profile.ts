// The saved profile, and the daily target it leads to.
//
// The app and the backend both need this: the app to show the target, the
// backend to block an unsafe one whatever the app sends. So this file and the
// ones it imports are copied to supabase/functions/_shared/logic (see
// scripts/sync-shared-logic). Edit them here, then run the script.

import type { ActivityLevel, Sex } from './energy.ts';
import { defaultMacros, type Macros, macrosToKcal } from './macros.ts';
import {
  ageOnDate,
  calcTarget,
  type GoalInput,
  type IsoDate,
  isCustomTargetAllowed,
  type TargetError,
  type TargetInput,
  type TargetOk,
} from './target.ts';
import type { UnitSystem } from './units.ts';

/** Always metric (CLAUDE.md rule 7); `units` only says how to display it. */
export interface Profile {
  units: UnitSystem;
  sex: Sex;
  birth_date: IsoDate;
  height_cm: number;
  weight_kg: number;
  /** The day weight_kg was measured. The backend sets it; missing = today. */
  weighed_on?: IsoDate;
  activity: ActivityLevel;
  goal: GoalInput;
  /** The user's own macros; null or missing = use the suggested split. */
  custom_macros?: Macros | null;
}

/** The calculator's input for a profile on a given day. */
export function profileToTargetInput(profile: Profile, today: IsoDate): TargetInput {
  return {
    metrics: {
      sex: profile.sex,
      age_years: ageOnDate(profile.birth_date, today),
      height_cm: profile.height_cm,
      weight_kg: profile.weight_kg,
      activity: profile.activity,
    },
    goal: profile.goal,
    today,
    weighed_on: profile.weighed_on,
  };
}

/** Weights closer than this are the same: the app shows one decimal place. */
export const SAME_WEIGHT_KG = 0.05;

/**
 * The weigh-in date to use for a weight the user has just typed: an unchanged
 * weight keeps its old date, a new one was measured today. save_profile() in
 * the database applies the same rule.
 */
export function weighedOn(weight_kg: number, saved: Profile | null, today: IsoDate): IsoDate {
  if (saved?.weighed_on && Math.abs(saved.weight_kg - weight_kg) < SAME_WEIGHT_KG) return saved.weighed_on;
  return today;
}

export type DailyTarget =
  | { ok: true; target_kcal: number; macros: Macros; details: TargetOk }
  | { ok: false; errors: (TargetError | { code: 'CUSTOM_OUTSIDE_SAFE_RANGE'; min_kcal: number; max_kcal: number })[] };

/**
 * The calories and macros to eat today: the user's own macros if they set
 * them, otherwise the suggested split. Blocked goals come back as errors.
 */
export function dailyTarget(profile: Profile, today: IsoDate): DailyTarget {
  const result = calcTarget(profileToTargetInput(profile, today));
  if (!result.ok) return result;

  if (profile.custom_macros) {
    const target_kcal = macrosToKcal(profile.custom_macros);
    if (!isCustomTargetAllowed(result.range, target_kcal)) {
      return {
        ok: false,
        errors: [
          {
            code: 'CUSTOM_OUTSIDE_SAFE_RANGE',
            min_kcal: result.range.min_target_kcal,
            max_kcal: result.range.ceiling_kcal,
          },
        ],
      };
    }
    return { ok: true, target_kcal, macros: profile.custom_macros, details: result };
  }

  return {
    ok: true,
    target_kcal: result.target_kcal,
    macros: defaultMacros(result.target_kcal, profile.weight_kg, profile.goal.type),
    details: result,
  };
}
