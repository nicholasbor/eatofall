import { describe, expect, it } from '@jest/globals';

import { goalEnd } from './goalEnd';
import { dailyTarget, type Profile } from './profile';

const TODAY = '2026-12-25';
const PROFILE: Profile = {
  units: 'metric',
  sex: 'male',
  birth_date: '1990-01-01',
  height_cm: 180,
  weight_kg: 80,
  weighed_on: '2026-12-01',
  activity: 'moderate',
  goal: { type: 'lose_fat', goal_weight_kg: 75, goal_date: '2027-06-01' },
  custom_macros: null,
};

describe('goalEnd', () => {
  it('offers nothing while the goal is running', () => {
    expect(goalEnd(PROFILE, TODAY)).toBeNull();
    expect(goalEnd({ ...PROFILE, goal: { type: 'recomposition' } }, TODAY)).toBeNull();
  });

  it('offers maintenance once the goal weight is reached', () => {
    for (const weight_kg of [75, 74.2]) {
      const end = goalEnd({ ...PROFILE, weight_kg }, TODAY);
      expect(end?.reason).toBe('reached');
      expect(end?.maintenance.goal).toEqual({ type: 'maintenance' });
      expect(end?.maintenance.weight_kg).toBe(weight_kg);
    }
  });

  it('offers maintenance once the date passes', () => {
    const end = goalEnd({ ...PROFILE, goal: { ...PROFILE.goal, goal_date: TODAY } }, TODAY);
    expect(end?.reason).toBe('date_passed');
  });

  it('says it was reached when the date has passed as well', () => {
    const goal = { type: 'lose_fat' as const, goal_weight_kg: 81, goal_date: '2026-12-01' };
    expect(goalEnd({ ...PROFILE, goal }, TODAY)?.reason).toBe('reached');
  });

  it('drops macros set for losing fat, and gives a target that is allowed', () => {
    const custom_macros = { protein_g: 160, fat_g: 60, carbs_g: 200 };
    const end = goalEnd({ ...PROFILE, weight_kg: 75, custom_macros }, TODAY);
    expect(end?.maintenance.custom_macros).toBeNull();
    const target = dailyTarget(end!.maintenance, TODAY);
    expect(target.ok && target.target_kcal).toBe(end!.maintenance_kcal);
  });

  it('offers nothing when the date is only too soon', () => {
    expect(goalEnd({ ...PROFILE, goal: { ...PROFILE.goal, goal_date: '2026-12-30' } }, TODAY)).toBeNull();
  });
});
