import { describe, expect, it } from '@jest/globals';

import { formatKcal, missingFieldsMessage, targetErrorMessage } from './targetMessages';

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
});
