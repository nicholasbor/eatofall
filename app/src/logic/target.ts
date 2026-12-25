// Daily calorie target from a goal, with the safety checks as hard blocks.
// Source: docs/calorie-logic.md, sections 3, 4 and 6.
//
// The result is a "discriminated union": either { ok: true, ... } with a
// target, or { ok: false, errors } with the reasons it was blocked. The
// screen checks `result.ok` and TypeScript then knows which fields exist.

import { type BodyMetrics, calcSafeRange, isUnderweight, minHealthyWeightKg, type SafeRange } from './energy.ts';

export type GoalType = 'lose_fat' | 'recomposition' | 'maintenance';

/** A calendar date as 'YYYY-MM-DD', with no time or time zone. */
export type IsoDate = string;

export interface GoalInput {
  type: GoalType;
  /** Required for lose_fat. */
  goal_weight_kg?: number;
  /** Required for lose_fat. */
  goal_date?: IsoDate;
}

export interface TargetInput {
  metrics: BodyMetrics;
  goal: GoalInput;
  /** Passed in rather than read from the clock, so tests are repeatable. */
  today: IsoDate;
  /**
   * The day current weight was measured; today if left out. The deficit is
   * spread from this day to the goal date. Without it, the target would drop a
   * little every day until the next weigh-in, and a goal set at the fastest
   * safe pace would be blocked the very next day.
   */
  weighed_on?: IsoDate;
}

export type TargetError =
  | { code: 'INVALID_METRICS'; field: 'age_years' | 'height_cm' | 'weight_kg' }
  | { code: 'UNDER_18' }
  /** BMI is already under 18.5, and this goal eats below TDEE. */
  | { code: 'UNDERWEIGHT' }
  | { code: 'GOAL_WEIGHT_MISSING' }
  | { code: 'GOAL_DATE_MISSING' }
  | { code: 'GOAL_WEIGHT_NOT_BELOW_CURRENT' }
  | { code: 'GOAL_BMI_TOO_LOW'; min_goal_weight_kg: number }
  | { code: 'GOAL_DATE_NOT_IN_FUTURE' }
  | {
      code: 'GOAL_DATE_TOO_SOON';
      required_deficit_kcal: number;
      max_deficit_kcal: number;
      /** null when no deficit is safe (TDEE is already at the floor). */
      earliest_safe_date: IsoDate | null;
    };

export interface TargetOk {
  ok: true;
  range: SafeRange;
  /** The suggested daily target. */
  target_kcal: number;
  /** The band this goal type suggests (e.g. 5–15% below TDEE for recomposition). */
  goal_min_kcal: number;
  goal_max_kcal: number;
  /** lose_fat only: the daily deficit the goal needs. */
  daily_deficit_kcal?: number;
  /** lose_fat only: expected weekly loss at that deficit. */
  weekly_change_kg?: number;
}

export type TargetResult = TargetOk | { ok: false; errors: TargetError[] };

export const KCAL_PER_KG_FAT = 7700;
export const MIN_AGE_YEARS = 18;

/** Whole days from `from` to `to` (negative if `to` is earlier). */
export function daysBetween(from: IsoDate, to: IsoDate): number {
  return Math.round((parseIsoDate(to) - parseIsoDate(from)) / 86_400_000);
}

export function addDays(date: IsoDate, days: number): IsoDate {
  return new Date(parseIsoDate(date) + days * 86_400_000).toISOString().slice(0, 10);
}

/** ISO dates sort like text, so the later one is simply the bigger string. */
function laterOf(a: IsoDate, b: IsoDate): IsoDate {
  return a > b ? a : b;
}

/** Age in whole years on a given date. */
export function ageOnDate(birth_date: IsoDate, on: IsoDate): number {
  const [by, bm, bd] = birth_date.split('-').map(Number);
  const [y, m, d] = on.split('-').map(Number);
  const hadBirthday = m > bm || (m === bm && d >= bd);
  return y - by - (hadBirthday ? 0 : 1);
}

function parseIsoDate(date: IsoDate): number {
  const [y, m, d] = date.split('-').map(Number);
  // Date.UTC avoids daylight-saving shifts when counting days.
  return Date.UTC(y, m - 1, d);
}

function checkMetrics(m: BodyMetrics): TargetError[] {
  const errors: TargetError[] = [];
  if (!(m.age_years > 0 && m.age_years < 120)) errors.push({ code: 'INVALID_METRICS', field: 'age_years' });
  if (!(m.height_cm >= 100 && m.height_cm <= 250)) errors.push({ code: 'INVALID_METRICS', field: 'height_cm' });
  if (!(m.weight_kg >= 30 && m.weight_kg <= 300)) errors.push({ code: 'INVALID_METRICS', field: 'weight_kg' });
  if (errors.length === 0 && m.age_years < MIN_AGE_YEARS) errors.push({ code: 'UNDER_18' });
  return errors;
}

/** Works out the daily target for a goal, or the reasons it is blocked. */
export function calcTarget(input: TargetInput): TargetResult {
  const { metrics, goal, today } = input;

  const metricErrors = checkMetrics(metrics);
  if (metricErrors.length > 0) return { ok: false, errors: metricErrors };

  const range = calcSafeRange(metrics);
  const tdee = range.tdee_kcal;

  if (goal.type === 'maintenance') {
    // Section 4: TDEE ± 5%. The floor still applies.
    return {
      ok: true,
      range,
      target_kcal: tdee,
      goal_min_kcal: Math.max(tdee * 0.95, range.min_target_kcal),
      goal_max_kcal: range.ceiling_kcal,
    };
  }

  // Section 6, rule 6: both other goals eat below TDEE
  if (isUnderweight(metrics)) return { ok: false, errors: [{ code: 'UNDERWEIGHT' }] };

  if (goal.type === 'recomposition') {
    // Section 4: 5–15% below TDEE. Suggest the middle: 10% below.
    const min = Math.max(tdee * 0.85, range.min_target_kcal);
    const max = tdee * 0.95;
    return {
      ok: true,
      range,
      target_kcal: Math.max(tdee * 0.9, min),
      goal_min_kcal: min,
      goal_max_kcal: max,
    };
  }

  // lose_fat: sections 3 and 6.
  const errors: TargetError[] = [];
  if (goal.goal_weight_kg === undefined) errors.push({ code: 'GOAL_WEIGHT_MISSING' });
  if (goal.goal_date === undefined) errors.push({ code: 'GOAL_DATE_MISSING' });
  if (goal.goal_weight_kg === undefined || goal.goal_date === undefined) return { ok: false, errors };

  const goalWeight = goal.goal_weight_kg;
  const minWeight = minHealthyWeightKg(metrics.height_cm);
  if (goalWeight < minWeight) errors.push({ code: 'GOAL_BMI_TOO_LOW', min_goal_weight_kg: minWeight });
  if (goalWeight >= metrics.weight_kg) errors.push({ code: 'GOAL_WEIGHT_NOT_BELOW_CURRENT' });

  // A weigh-in "in the future" (a wrong clock) counts as today.
  const from = input.weighed_on !== undefined && input.weighed_on < today ? input.weighed_on : today;
  const days = daysBetween(from, goal.goal_date);
  if (daysBetween(today, goal.goal_date) <= 0) errors.push({ code: 'GOAL_DATE_NOT_IN_FUTURE' });
  if (errors.length > 0) return { ok: false, errors };

  const kgToLose = metrics.weight_kg - goalWeight;
  const requiredDeficit = (kgToLose * KCAL_PER_KG_FAT) / days;

  if (requiredDeficit > range.max_deficit_kcal) {
    // Rule 3: reject the date and offer the earliest safe one.
    const safeDays = Math.ceil((kgToLose * KCAL_PER_KG_FAT) / range.max_deficit_kcal);
    return {
      ok: false,
      errors: [
        {
          code: 'GOAL_DATE_TOO_SOON',
          required_deficit_kcal: requiredDeficit,
          max_deficit_kcal: range.max_deficit_kcal,
          earliest_safe_date: range.max_deficit_kcal > 0 ? laterOf(addDays(from, safeDays), addDays(today, 1)) : null,
        },
      ],
    };
  }

  return {
    ok: true,
    range,
    target_kcal: tdee - requiredDeficit,
    goal_min_kcal: range.min_target_kcal,
    goal_max_kcal: tdee,
    daily_deficit_kcal: requiredDeficit,
    weekly_change_kg: -(requiredDeficit * 7) / KCAL_PER_KG_FAT,
  };
}

/**
 * Section 6, rule 4: a custom target is saved only inside the safe range.
 * The lower bound is TDEE minus the max deficit (at or above the floor),
 * so a custom target can't sneak past the deficit cap either.
 */
export function isCustomTargetAllowed(range: SafeRange, custom_kcal: number): boolean {
  return custom_kcal >= range.min_target_kcal && custom_kcal <= range.ceiling_kcal;
}
