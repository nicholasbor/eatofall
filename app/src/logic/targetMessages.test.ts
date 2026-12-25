import { describe, expect, it } from '@jest/globals';

import type { TargetError } from './target';
import {
  blockedMessage,
  customErrorMessage,
  formatKcal,
  macroWarningMessage,
  missingFieldsMessage,
  targetErrorMessage,
} from './targetMessages';

describe('formatKcal', () => {
  it('rounds and adds thousands separators', () => {
    expect(formatKcal(2068.6)).toBe('2,069');
    expect(formatKcal(950)).toBe('950');
    expect(formatKcal(12345)).toBe('12,345');
  });
});

describe('messages', () => {
  it('lists missing fields', () => {
    expect(missingFieldsMessage(['sex', 'height'])).toBe('To see your target, fill in: sex, height.');
  });

  it('offers the earliest safe date', () => {
    const text = targetErrorMessage(
      { code: 'GOAL_DATE_TOO_SOON', required_deficit_kcal: 1375, max_deficit_kcal: 689.75, earliest_safe_date: '2027-02-05' },
      'metric',
    );
    expect(text).toBe(
      'That date needs a deficit of 1,375 kcal a day, more than your safe maximum of 690. The earliest safe date is 05/02/2027.',
    );
  });

  it('gives the lowest healthy goal weight in the user’s units', () => {
    expect(targetErrorMessage({ code: 'GOAL_BMI_TOO_LOW', min_goal_weight_kg: 59.94 }, 'metric')).toContain('60.0 kg');
    expect(targetErrorMessage({ code: 'GOAL_BMI_TOO_LOW', min_goal_weight_kg: 59.94 }, 'imperial')).toContain('132.3 lb');
  });

  it('has words for every other blocked rule', () => {
    const cases: [TargetError, string][] = [
      [{ code: 'INVALID_METRICS', field: 'age_years' }, 'date of birth'],
      [{ code: 'INVALID_METRICS', field: 'height_cm' }, 'between 100 and 250 cm'],
      [{ code: 'INVALID_METRICS', field: 'weight_kg' }, 'between 30 and 300 kg'],
      [{ code: 'UNDER_18' }, 'from age 18'],
      [{ code: 'UNDERWEIGHT' }, 'Choose Maintenance'],
      [{ code: 'GOAL_WEIGHT_MISSING' }, 'Add a goal weight'],
      [{ code: 'GOAL_DATE_MISSING' }, 'Add a goal date'],
      [{ code: 'GOAL_WEIGHT_NOT_BELOW_CURRENT' }, 'below your current weight'],
      [{ code: 'GOAL_DATE_NOT_IN_FUTURE' }, 'after today'],
    ];
    for (const [error, words] of cases) expect(targetErrorMessage(error, 'metric')).toContain(words);
  });

  it('suggests another goal when no date would be safe', () => {
    const text = targetErrorMessage(
      { code: 'GOAL_DATE_TOO_SOON', required_deficit_kcal: 500, max_deficit_kcal: 0, earliest_safe_date: null },
      'metric',
    );
    expect(text).toContain('Try Body recomposition or Maintenance');
  });

  it('joins every reason a saved goal is blocked', () => {
    const text = blockedMessage(
      [{ code: 'CUSTOM_OUTSIDE_SAFE_RANGE', min_kcal: 1500, max_kcal: 2100 }, { code: 'GOAL_DATE_NOT_IN_FUTURE' }],
      'metric',
    );
    expect(text).toBe(
      'Your own macros no longer fit your safe range of 1,500 to 2,100 kcal a day. Your goal date needs to be after today.',
    );
  });

  it('explains problems with custom macros', () => {
    expect(customErrorMessage({ code: 'MACROS_NOT_NUMBERS' })).toContain('in grams');
    expect(
      customErrorMessage({ code: 'KCAL_OUTSIDE_SAFE_RANGE', kcal: 1100, min_kcal: 1500, max_kcal: 2100 }),
    ).toContain('come to 1,100 kcal. Adjust them to land between 1,500 and 2,100 kcal');
    expect(macroWarningMessage('PROTEIN_LOW')).toContain('0.8 g per kg');
    expect(macroWarningMessage('FAT_LOW')).toContain('20% of calories');
  });
});
