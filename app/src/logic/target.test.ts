import { describe, expect, it } from '@jest/globals';

import { BodyMetrics, minHealthyWeightKg } from './energy';
import {
  addDays,
  ageOnDate,
  calcTarget,
  daysBetween,
  isCustomTargetAllowed,
  TargetInput,
} from './target';

const today = '2026-12-11';
const nick: BodyMetrics = { sex: 'male', age_years: 30, height_cm: 180, weight_kg: 80, activity: 'moderate' };
const loseFat = (goal_weight_kg: number, goal_date: string): TargetInput => ({
  metrics: nick,
  goal: { type: 'lose_fat', goal_weight_kg, goal_date },
  today,
});

describe('date helpers', () => {
  it('counts days across months and years', () => {
    expect(daysBetween('2026-12-11', '2027-01-08')).toBe(28);
    expect(addDays('2026-12-11', 56)).toBe('2027-02-05');
  });

  it('works out age from a birth date', () => {
    expect(ageOnDate('1996-12-11', today)).toBe(30);
    expect(ageOnDate('1996-12-12', today)).toBe(29);
    expect(ageOnDate('2008-12-12', today)).toBe(17);
  });
});

describe('minHealthyWeightKg', () => {
  it('gives a BMI of 18.5', () => {
    expect(minHealthyWeightKg(180)).toBeCloseTo(59.94, 2);
  });
});

describe('calcTarget: worked example', () => {
  it('rejects 75 kg in 4 weeks and offers the earliest safe date', () => {
    const result = calcTarget(loseFat(75, '2027-01-08'));
    expect(result.ok).toBe(false);
    if (result.ok) return; // tells TypeScript which branch we are in
    expect(result.errors).toHaveLength(1);
    const error = result.errors[0];
    expect(error.code).toBe('GOAL_DATE_TOO_SOON');
    if (error.code !== 'GOAL_DATE_TOO_SOON') return;
    expect(error.required_deficit_kcal).toBeCloseTo(1375, 5);
    expect(error.earliest_safe_date).toBe('2027-02-05'); // 56 days (8 weeks)
  });

  it('accepts 75 kg on the earliest safe date at about 2,069 kcal', () => {
    const result = calcTarget(loseFat(75, '2027-02-05'));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    // 56 days gives a deficit of 687.5, just under the 689.75 cap
    expect(Math.round(result.target_kcal)).toBe(2072);
    expect(result.daily_deficit_kcal).toBeCloseTo(687.5, 5);
    expect(result.weekly_change_kg).toBeCloseTo(-0.625, 3);
  });

  it('gives 2,345–2,621 kcal for body recomposition', () => {
    const result = calcTarget({ metrics: nick, goal: { type: 'recomposition' }, today });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(Math.round(result.goal_min_kcal)).toBe(2345);
    expect(Math.round(result.goal_max_kcal)).toBe(2621);
    expect(Math.round(result.target_kcal)).toBe(2483);
  });

  it('gives 2,621–2,897 kcal for maintenance', () => {
    const result = calcTarget({ metrics: nick, goal: { type: 'maintenance' }, today });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(Math.round(result.goal_min_kcal)).toBe(2621);
    expect(Math.round(result.goal_max_kcal)).toBe(2897);
    expect(Math.round(result.target_kcal)).toBe(2759);
  });
});

describe('calcTarget: blocks', () => {
  const codes = (input: TargetInput) => {
    const result = calcTarget(input);
    return result.ok ? [] : result.errors.map((e) => e.code);
  };

  it('blocks under-18s for every goal type', () => {
    const teen = { ...nick, age_years: 17 };
    expect(codes({ metrics: teen, goal: { type: 'maintenance' }, today })).toEqual(['UNDER_18']);
    expect(codes({ metrics: teen, goal: { type: 'recomposition' }, today })).toEqual(['UNDER_18']);
    expect(codes({ ...loseFat(75, '2027-06-01'), metrics: teen })).toEqual(['UNDER_18']);
  });

  it('allows exactly 18', () => {
    expect(calcTarget({ metrics: { ...nick, age_years: 18 }, goal: { type: 'maintenance' }, today }).ok).toBe(true);
  });

  it('blocks a goal weight under BMI 18.5', () => {
    expect(codes(loseFat(59.9, '2028-06-01'))).toEqual(['GOAL_BMI_TOO_LOW']);
    expect(calcTarget(loseFat(60, '2028-06-01')).ok).toBe(true);
  });

  it('blocks a goal weight that is not a loss', () => {
    expect(codes(loseFat(80, '2027-06-01'))).toEqual(['GOAL_WEIGHT_NOT_BELOW_CURRENT']);
  });

  it('blocks a goal date of today or earlier', () => {
    expect(codes(loseFat(75, today))).toEqual(['GOAL_DATE_NOT_IN_FUTURE']);
  });

  it('needs a goal weight and date to lose fat', () => {
    expect(codes({ metrics: nick, goal: { type: 'lose_fat' }, today })).toEqual(['GOAL_WEIGHT_MISSING', 'GOAL_DATE_MISSING']);
  });

  it('rejects impossible body metrics', () => {
    expect(codes({ metrics: { ...nick, weight_kg: 0 }, goal: { type: 'maintenance' }, today })).toEqual(['INVALID_METRICS']);
    expect(codes({ metrics: { ...nick, height_cm: 18 }, goal: { type: 'maintenance' }, today })).toEqual(['INVALID_METRICS']);
  });

  it('offers no safe date when no deficit is safe', () => {
    const small: BodyMetrics = { sex: 'female', age_years: 60, height_cm: 150, weight_kg: 45, activity: 'sedentary' };
    // BMR 926.5, TDEE 1,111.8, below the 1,200 floor, so the max deficit is 0
    const result = calcTarget({ metrics: small, goal: { type: 'lose_fat', goal_weight_kg: 43, goal_date: '2027-12-01' }, today });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    const error = result.errors[0];
    expect(error.code).toBe('GOAL_DATE_TOO_SOON');
    if (error.code !== 'GOAL_DATE_TOO_SOON') return;
    expect(error.earliest_safe_date).toBeNull();
  });
});

describe('someone already under BMI 18.5', () => {
  // 180 cm at 58 kg is a BMI of 17.9. TDEE = (580 + 1125 - 150 + 5) x 1.55 = 2,418
  const thin: BodyMetrics = { ...nick, weight_kg: 58 };
  const run = (type: 'recomposition' | 'maintenance') => calcTarget({ metrics: thin, goal: { type }, today });

  it('can’t choose recomposition, which eats below TDEE', () => {
    const result = run('recomposition');
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors.map((e) => e.code)).toEqual(['UNDERWEIGHT']);
  });

  it('can’t choose to lose fat', () => {
    const result = calcTarget({ metrics: thin, goal: { type: 'lose_fat', goal_weight_kg: 57, goal_date: '2027-12-01' }, today });
    expect(result.ok).toBe(false);
  });

  it('gets TDEE for maintenance, and never a custom target below it', () => {
    const result = run('maintenance');
    if (!result.ok) throw new Error('expected ok');
    expect(result.target_kcal).toBeCloseTo(2418, 0);
    expect(result.goal_min_kcal).toBeCloseTo(2418, 0);
    expect(isCustomTargetAllowed(result.range, 2400)).toBe(false);
    expect(isCustomTargetAllowed(result.range, 2450)).toBe(true);
  });

  it('changes nothing at exactly 18.5 or above', () => {
    const edge = { ...nick, weight_kg: minHealthyWeightKg(180) };
    expect(calcTarget({ metrics: edge, goal: { type: 'recomposition' }, today }).ok).toBe(true);
  });
});

describe('isCustomTargetAllowed', () => {
  const result = calcTarget({ metrics: nick, goal: { type: 'maintenance' }, today });
  if (!result.ok) throw new Error('expected ok');
  const { range } = result;

  it('allows targets inside the safe range', () => {
    expect(isCustomTargetAllowed(range, 2100)).toBe(true);
    expect(isCustomTargetAllowed(range, 2850)).toBe(true);
  });

  it('blocks targets below TDEE − max deficit or above the ceiling', () => {
    expect(isCustomTargetAllowed(range, 2000)).toBe(false);
    expect(isCustomTargetAllowed(range, 1780)).toBe(false); // at the floor, but a 979 kcal deficit
    expect(isCustomTargetAllowed(range, 2950)).toBe(false);
  });
});
