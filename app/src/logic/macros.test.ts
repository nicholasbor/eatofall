import { describe, expect, it } from '@jest/globals';

import { carbsToFill, checkCustomMacros, defaultMacros, macrosToKcal, percentToGrams } from './macros';

describe('defaultMacros', () => {
  it('splits a maintenance target for an 80 kg man', () => {
    const m = defaultMacros(2759, 80, 'maintenance');
    expect(m.protein_g).toBeCloseTo(128, 5); // 1.6 g/kg
    expect(m.fat_g).toBeCloseTo(76.64, 2); // 25% of 2,759 kcal ÷ 9
    expect(macrosToKcal(m)).toBeCloseTo(2759, 5); // carbs fill the rest exactly
  });

  it('uses the top of the protein range for recomposition', () => {
    expect(defaultMacros(2483, 80, 'recomposition').protein_g).toBeCloseTo(176, 5);
  });
});

describe('carbsToFill', () => {
  it('never goes negative', () => {
    expect(carbsToFill(1000, 200, 100)).toBe(0);
  });
});

describe('percentToGrams', () => {
  it('converts % of calories to grams', () => {
    expect(percentToGrams(2000, 30, 'protein')).toBe(150);
    expect(percentToGrams(2000, 30, 'fat')).toBeCloseTo(66.67, 2);
  });
});

describe('checkCustomMacros', () => {
  it('accepts macros within ±5% of the target', () => {
    // 4 × 150 + 4 × 200 + 9 × 70 = 2,030 kcal, 1.5% over 2,000
    const check = checkCustomMacros({ protein_g: 150, carbs_g: 200, fat_g: 70 }, 2000, 80);
    expect(check.ok).toBe(true);
    expect(check.total_kcal).toBe(2030);
    expect(check.warnings).toEqual([]);
  });

  it('blocks macros more than 5% off the target', () => {
    // 4 × 150 + 4 × 250 + 9 × 70 = 2,230 kcal, 11.5% over
    expect(checkCustomMacros({ protein_g: 150, carbs_g: 250, fat_g: 70 }, 2000, 80).ok).toBe(false);
  });

  it('warns, but does not block, on low protein or fat', () => {
    // 4 × 50 + 4 × 380 + 9 × 30 = 1,990 kcal
    const check = checkCustomMacros({ protein_g: 50, carbs_g: 380, fat_g: 30 }, 2000, 80);
    expect(check.ok).toBe(true);
    expect(check.warnings).toEqual(['PROTEIN_LOW', 'FAT_LOW']);
  });
});
