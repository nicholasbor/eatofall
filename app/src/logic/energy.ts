// Energy maths: BMR, TDEE and the safe calorie range.
// Source of every formula: docs/calorie-logic.md, sections 1, 2 and 5.
//
// These are pure functions: same input, same output, no screens, no database,
// no clock. That makes them easy to unit test (CLAUDE.md rule 6).
// Numbers are kept unrounded here; screens round them for display.

export type Sex = 'male' | 'female';

export type ActivityLevel = 'sedentary' | 'light' | 'moderate' | 'very';

// Section 2 of docs/calorie-logic.md.
export const ACTIVITY_FACTORS: Record<ActivityLevel, number> = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  very: 1.725,
};

export interface BodyMetrics {
  sex: Sex;
  age_years: number;
  height_cm: number;
  weight_kg: number;
  activity: ActivityLevel;
}

/** Basal metabolic rate (Mifflin-St Jeor), in kcal a day. */
export function calcBmr(m: BodyMetrics): number {
  const s = m.sex === 'male' ? 5 : -161;
  return 10 * m.weight_kg + 6.25 * m.height_cm - 5 * m.age_years + s;
}

/** Total daily energy expenditure, in kcal a day. */
export function calcTdee(m: BodyMetrics): number {
  return calcBmr(m) * ACTIVITY_FACTORS[m.activity];
}

export interface SafeRange {
  bmr_kcal: number;
  tdee_kcal: number;
  /** max(BMR, 1200 for women or 1500 for men). */
  floor_kcal: number;
  /** The biggest daily deficit allowed for this person. */
  max_deficit_kcal: number;
  /**
   * The lowest daily target allowed: TDEE minus the max deficit. This is at or
   * above the floor, except when TDEE itself is below the floor (a very small,
   * sedentary person) or BMI is under 18.5: then the max deficit is 0 and the
   * lowest target is TDEE.
   */
  min_target_kcal: number;
  /** The highest daily target allowed: TDEE × 1.05. */
  ceiling_kcal: number;
}

/** The bottom of the healthy BMI range (section 6, rule 2). */
export const MIN_BMI = 18.5;

/** The weight that gives a BMI of 18.5 at this height. */
export function minHealthyWeightKg(height_cm: number): number {
  const h_m = height_cm / 100;
  return MIN_BMI * h_m * h_m;
}

/** Already below a healthy weight, so any deficit is unsafe. */
export function isUnderweight(m: Pick<BodyMetrics, 'height_cm' | 'weight_kg'>): boolean {
  return m.weight_kg < minHealthyWeightKg(m.height_cm);
}

/** Section 5: the per-person floor, max deficit and ceiling. */
export function calcSafeRange(m: BodyMetrics): SafeRange {
  const bmr = calcBmr(m);
  const tdee = calcTdee(m);
  const floor = Math.max(bmr, m.sex === 'female' ? 1200 : 1500);
  // Section 6, rule 6: no deficit at all for someone under BMI 18.5
  const maxDeficit = isUnderweight(m) ? 0 : Math.max(0, Math.min(0.25 * tdee, 1000, 11 * m.weight_kg, tdee - floor));
  return {
    bmr_kcal: bmr,
    tdee_kcal: tdee,
    floor_kcal: floor,
    max_deficit_kcal: maxDeficit,
    min_target_kcal: tdee - maxDeficit,
    ceiling_kcal: tdee * 1.05,
  };
}
