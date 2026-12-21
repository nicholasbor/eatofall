/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from '@jest/globals';

import { macrosToKcal } from './macros';
import { dailyTarget, type Profile, weighedOn } from './profile';
import { addDays, calcTarget } from './target';

const TODAY = '2026-12-22';

/** The worked example in docs/calorie-logic.md: male, 180 cm, 80 kg, moderately active. */
const PROFILE: Profile = {
  units: 'metric',
  sex: 'male',
  birth_date: '1996-01-01',
  height_cm: 180,
  weight_kg: 80,
  weighed_on: TODAY,
  activity: 'moderate',
  goal: { type: 'maintenance' },
};

describe('dailyTarget', () => {
  it('uses the suggested split by default, and its macros add up', () => {
    const target = dailyTarget(PROFILE, TODAY);
    expect(target.ok && Math.round(target.target_kcal)).toBe(2759);
    expect(target.ok && Math.abs(macrosToKcal(target.macros) - target.target_kcal)).toBeLessThan(1);
  });

  it('uses custom macros inside the safe range and blocks them outside it', () => {
    const ok = dailyTarget({ ...PROFILE, custom_macros: { protein_g: 160, fat_g: 70, carbs_g: 250 } }, TODAY);
    expect(ok).toMatchObject({ ok: true, target_kcal: 2270 });
    const low = dailyTarget({ ...PROFILE, custom_macros: { protein_g: 100, fat_g: 30, carbs_g: 100 } }, TODAY);
    expect(low).toMatchObject({ ok: false, errors: [{ code: 'CUSTOM_OUTSIDE_SAFE_RANGE' }] });
  });

  it('blocks unsafe goals', () => {
    const under18 = dailyTarget({ ...PROFILE, birth_date: '2010-01-01' }, TODAY);
    expect(under18).toMatchObject({ ok: false, errors: [{ code: 'UNDER_18' }] });
  });
});

describe('the weigh-in date', () => {
  // The fastest safe date the calculator offers for 80 kg → 75 kg
  const tooSoon = calcTarget({
    metrics: { sex: 'male', age_years: 30, height_cm: 180, weight_kg: 80, activity: 'moderate' },
    goal: { type: 'lose_fat', goal_weight_kg: 75, goal_date: '2027-01-10' },
    today: TODAY,
  });
  const error = tooSoon.ok ? undefined : tooSoon.errors[0];
  const goal_date = error?.code === 'GOAL_DATE_TOO_SOON' ? (error.earliest_safe_date as string) : '';
  const losing: Profile = { ...PROFILE, goal: { type: 'lose_fat', goal_weight_kg: 75, goal_date } };

  it('keeps the target steady between weigh-ins', () => {
    const first = dailyTarget(losing, TODAY);
    const later = dailyTarget(losing, addDays(TODAY, 5));
    expect(first.ok).toBe(true);
    expect(later.ok && later.target_kcal).toBeCloseTo(first.ok ? first.target_kcal : 0);
  });

  it('still blocks once the goal date has passed', () => {
    expect(dailyTarget(losing, goal_date)).toMatchObject({ ok: false, errors: [{ code: 'GOAL_DATE_NOT_IN_FUTURE' }] });
  });

  it('only moves when the weight changes', () => {
    expect(weighedOn(80.02, PROFILE, '2027-01-05')).toBe(TODAY);
    expect(weighedOn(79.5, PROFILE, '2027-01-05')).toBe('2027-01-05');
    expect(weighedOn(80, null, '2027-01-05')).toBe('2027-01-05');
  });
});

describe('the backend copy', () => {
  // The backend runs the same calculator. If this fails, run: node scripts/sync-shared-logic/sync.mjs
  it.each(['energy.ts', 'macros.ts', 'profile.ts', 'target.ts', 'units.ts'])('%s matches the app', (file) => {
    const shared = join(__dirname, '../../../supabase/functions/_shared/logic', file);
    const read = (path: string) => readFileSync(path, 'utf8').replace(/\r\n/g, '\n');
    expect(read(shared)).toBe(read(join(__dirname, file)));
  });
});
