import { describe, expect, it } from '@jest/globals';

import { BodyMetrics, calcBmr, calcSafeRange, calcTdee } from './energy';

// The worked example in docs/calorie-logic.md.
const nick: BodyMetrics = { sex: 'male', age_years: 30, height_cm: 180, weight_kg: 80, activity: 'moderate' };

describe('calcBmr', () => {
  it('matches the worked example (male)', () => {
    expect(calcBmr(nick)).toBe(1780);
  });

  it('uses −161 for women', () => {
    // 10 × 55 + 6.25 × 160 − 5 × 25 − 161 = 1264
    expect(calcBmr({ sex: 'female', age_years: 25, height_cm: 160, weight_kg: 55, activity: 'sedentary' })).toBe(1264);
  });
});

describe('calcTdee', () => {
  it('multiplies BMR by the activity factor', () => {
    expect(calcTdee(nick)).toBeCloseTo(2759, 0);
    expect(calcTdee({ ...nick, activity: 'sedentary' })).toBeCloseTo(2136, 0);
    expect(calcTdee({ ...nick, activity: 'very' })).toBeCloseTo(3070.5, 1);
  });
});

describe('calcSafeRange', () => {
  it('matches the worked example', () => {
    const r = calcSafeRange(nick);
    expect(r.floor_kcal).toBe(1780);
    // min(689.75, 1000, 880, 979) → 25% of TDEE wins
    expect(r.max_deficit_kcal).toBeCloseTo(689.75, 2);
    expect(Math.round(r.min_target_kcal)).toBe(2069);
    expect(Math.round(r.ceiling_kcal)).toBe(2897);
  });

  it('uses the 1,200 kcal minimum for women when BMR is lower', () => {
    const r = calcSafeRange({ sex: 'female', age_years: 50, height_cm: 155, weight_kg: 50, activity: 'light' });
    // BMR = 500 + 968.75 − 250 − 161 = 1057.75, so the floor is 1200
    expect(r.floor_kcal).toBe(1200);
    // TDEE = 1454.4; TDEE − floor = 254.4 is the smallest cap
    expect(r.max_deficit_kcal).toBeCloseTo(254.4, 1);
    expect(r.min_target_kcal).toBeCloseTo(1200, 5);
  });

  it('caps the deficit at 1,000 kcal for big, active people', () => {
    const r = calcSafeRange({ sex: 'male', age_years: 25, height_cm: 195, weight_kg: 130, activity: 'very' });
    expect(r.max_deficit_kcal).toBe(1000);
  });

  it('allows no deficit when TDEE is already below the floor', () => {
    const r = calcSafeRange({ sex: 'female', age_years: 60, height_cm: 150, weight_kg: 40, activity: 'sedentary' });
    expect(r.max_deficit_kcal).toBe(0);
    expect(r.min_target_kcal).toBeCloseTo(r.tdee_kcal, 5);
  });
});
