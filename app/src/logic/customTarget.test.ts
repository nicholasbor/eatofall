import { describe, expect, it } from '@jest/globals';

import { checkCustomTarget, customFormFrom, customKcal } from './customTarget';
import { calcTarget } from './target';

// The worked example: safe range 2,069–2,897 kcal.
const result = calcTarget({
  metrics: { sex: 'male', age_years: 30, height_cm: 180, weight_kg: 80, activity: 'moderate' },
  goal: { type: 'maintenance' },
  today: '2026-12-11',
});
if (!result.ok) throw new Error('expected ok');
const target = result;

describe('customKcal', () => {
  it('works out calories from the macros (4 / 9 / 4 kcal per gram)', () => {
    // 4 × 160 + 9 × 70 + 4 × 250 = 2,270
    expect(customKcal({ protein_g: '160', fat_g: '70', carbs_g: '250' })).toBe(2270);
  });

  it('is null until every box is a number', () => {
    expect(customKcal({ protein_g: '160', fat_g: '', carbs_g: '250' })).toBeNull();
  });
});

describe('checkCustomTarget', () => {
  it('accepts macros whose calories are in the safe range', () => {
    expect(checkCustomTarget({ protein_g: '160', fat_g: '70', carbs_g: '250' }, target, 80)).toEqual({
      ok: true,
      target_kcal: 2270,
      macros: { protein_g: 160, fat_g: 70, carbs_g: 250 },
      warnings: [],
    });
  });

  it('blocks macros that add up to less than TDEE − max deficit', () => {
    // 4 × 150 + 9 × 60 + 4 × 200 = 1,940, under 2,069
    const check = checkCustomTarget({ protein_g: '150', fat_g: '60', carbs_g: '200' }, target, 80);
    expect(check.ok).toBe(false);
    if (check.ok) return;
    const error = check.errors[0];
    expect(error.code).toBe('KCAL_OUTSIDE_SAFE_RANGE');
    if (error.code !== 'KCAL_OUTSIDE_SAFE_RANGE') return;
    expect(error.kcal).toBe(1940);
  });

  it('blocks macros that add up to more than the ceiling', () => {
    // 4 × 200 + 9 × 100 + 4 × 300 = 2,900, over 2,897
    expect(checkCustomTarget({ protein_g: '200', fat_g: '100', carbs_g: '300' }, target, 80).ok).toBe(false);
  });

  it('needs numbers in every box', () => {
    expect(checkCustomTarget({ protein_g: '', fat_g: '70', carbs_g: '250' }, target, 80)).toEqual({
      ok: false,
      errors: [{ code: 'MACROS_NOT_NUMBERS' }],
    });
  });

  it('warns, but does not block, on low protein or fat', () => {
    // 4 × 50 + 9 × 30 + 4 × 470 = 2,350
    const check = checkCustomTarget({ protein_g: '50', fat_g: '30', carbs_g: '470' }, target, 80);
    expect(check.ok).toBe(true);
    if (!check.ok) return;
    expect(check.warnings).toEqual(['PROTEIN_LOW', 'FAT_LOW']);
  });
});

describe('customFormFrom', () => {
  it('rounds the suggested macros into the boxes', () => {
    expect(customFormFrom({ protein_g: 128, fat_g: 76.64, carbs_g: 344.6 })).toEqual({
      protein_g: '128',
      fat_g: '77',
      carbs_g: '345',
    });
  });
});
