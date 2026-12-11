import { describe, expect, it } from '@jest/globals';

import { checkCustomTarget, customFormFrom, refillCarbs } from './customTarget';
import { calcTarget } from './target';

// The worked example: safe range 2,069–2,897 kcal.
const result = calcTarget({
  metrics: { sex: 'male', age_years: 30, height_cm: 180, weight_kg: 80, activity: 'moderate' },
  goal: { type: 'maintenance' },
  today: '2026-12-11',
});
if (!result.ok) throw new Error('expected ok');
const target = result;

describe('checkCustomTarget', () => {
  it('accepts a target in the safe range with macros that add up', () => {
    // 4 × 160 + 4 × 250 + 9 × 70 = 2,270 kcal
    const check = checkCustomTarget({ kcal: '2300', protein_g: '160', fat_g: '70', carbs_g: '250' }, target, 80);
    expect(check).toEqual({
      ok: true,
      target_kcal: 2300,
      macros: { protein_g: 160, fat_g: 70, carbs_g: 250 },
      warnings: [],
    });
  });

  it('blocks a target below TDEE − max deficit', () => {
    const check = checkCustomTarget({ kcal: '1800', protein_g: '150', fat_g: '60', carbs_g: '165' }, target, 80);
    expect(check.ok).toBe(false);
    if (check.ok) return;
    expect(check.errors[0].code).toBe('KCAL_OUTSIDE_SAFE_RANGE');
  });

  it('blocks a target above the ceiling', () => {
    const check = checkCustomTarget({ kcal: '3000', protein_g: '150', fat_g: '100', carbs_g: '375' }, target, 80);
    expect(check.ok).toBe(false);
  });

  it('blocks macros more than 5% away from the target', () => {
    const check = checkCustomTarget({ kcal: '2300', protein_g: '160', fat_g: '70', carbs_g: '150' }, target, 80);
    expect(check.ok).toBe(false);
    if (check.ok) return;
    expect(check.errors.map((e) => e.code)).toEqual(['MACROS_DONT_ADD_UP']);
  });

  it('needs numbers', () => {
    const blankKcal = checkCustomTarget({ kcal: '', protein_g: '1', fat_g: '1', carbs_g: '1' }, target, 80);
    expect(blankKcal).toEqual({ ok: false, errors: [{ code: 'KCAL_NOT_A_NUMBER' }] });
    const blankMacro = checkCustomTarget({ kcal: '2300', protein_g: '', fat_g: '70', carbs_g: '250' }, target, 80);
    expect(blankMacro).toEqual({ ok: false, errors: [{ code: 'MACROS_NOT_NUMBERS' }] });
  });

  it('passes on soft warnings without blocking', () => {
    // 4 × 50 + 4 × 470 + 9 × 30 = 2,350 kcal
    const check = checkCustomTarget({ kcal: '2300', protein_g: '50', fat_g: '30', carbs_g: '470' }, target, 80);
    expect(check.ok).toBe(true);
    if (!check.ok) return;
    expect(check.warnings).toEqual(['PROTEIN_LOW', 'FAT_LOW']);
  });
});

describe('refillCarbs', () => {
  it('fills carbs with the calories left over', () => {
    // 2,300 − 4 × 160 − 9 × 70 = 1,030 kcal = 257.5 g, shown as 258
    expect(refillCarbs({ kcal: '2300', protein_g: '160', fat_g: '70', carbs_g: '' }).carbs_g).toBe('258');
  });

  it('leaves the form alone until protein and fat are numbers', () => {
    const form = { kcal: '2300', protein_g: '', fat_g: '70', carbs_g: '200' };
    expect(refillCarbs(form)).toBe(form);
  });
});

describe('customFormFrom', () => {
  it('rounds the suggested values into the boxes', () => {
    expect(customFormFrom(2758.9, { protein_g: 128, fat_g: 76.64, carbs_g: 344.6 })).toEqual({
      kcal: '2759',
      protein_g: '128',
      fat_g: '77',
      carbs_g: '345',
    });
  });
});
