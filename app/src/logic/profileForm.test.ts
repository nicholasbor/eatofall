import { describe, expect, it } from '@jest/globals';

import {
  EMPTY_FORM,
  formatAuDate,
  formatDateInput,
  parseAuDate,
  parseNumber,
  parseProfileForm,
  Profile,
  ProfileForm,
  profileToForm,
  profileToTargetInput,
  switchUnits,
} from './profileForm';

const filled: ProfileForm = {
  ...EMPTY_FORM,
  sex: 'male',
  birth_date: '11/12/1996',
  height_cm: '180',
  weight: '80',
  activity: 'moderate',
  goal: 'lose_fat',
  goal_weight: '75',
  goal_date: '5/2/2027',
};

describe('dates', () => {
  it('reads Australian DD/MM/YYYY dates', () => {
    expect(parseAuDate('11/12/2026')).toBe('2026-12-11');
    expect(parseAuDate(' 5/2/2027 ')).toBe('2027-02-05');
  });

  it('rejects dates that do not exist or are not dates', () => {
    expect(parseAuDate('31/02/2027')).toBeNull();
    expect(parseAuDate('2027-02-05')).toBeNull();
    expect(parseAuDate('')).toBeNull();
  });

  it('formats dates back to DD/MM/YYYY', () => {
    expect(formatAuDate('2027-02-05')).toBe('05/02/2027');
  });
});

describe('formatDateInput', () => {
  it('adds slashes as digits are typed', () => {
    expect(formatDateInput('1')).toBe('1');
    expect(formatDateInput('11')).toBe('11');
    expect(formatDateInput('111')).toBe('11/1');
    expect(formatDateInput('1112')).toBe('11/12');
    expect(formatDateInput('11122')).toBe('11/12/2');
    expect(formatDateInput('11122026')).toBe('11/12/2026');
  });

  it('lets backspace remove a slash', () => {
    // '11/1' → backspace → '11/' → shown as '11'
    expect(formatDateInput('11/')).toBe('11');
  });

  it('ignores other characters and extra digits', () => {
    expect(formatDateInput('11/12/2026')).toBe('11/12/2026');
    expect(formatDateInput('11-12-20261')).toBe('11/12/2026');
  });
});

describe('parseNumber', () => {
  it('accepts decimals with a point or comma', () => {
    expect(parseNumber('80.5')).toBe(80.5);
    expect(parseNumber('80,5')).toBe(80.5);
  });

  it('rejects blanks, negatives and text', () => {
    expect(parseNumber('')).toBeNull();
    expect(parseNumber('-3')).toBeNull();
    expect(parseNumber('eighty')).toBeNull();
  });
});

describe('parseProfileForm', () => {
  it('converts a filled metric form into a profile', () => {
    const result = parseProfileForm(filled);
    expect(result).toEqual({
      ok: true,
      profile: {
        units: 'metric',
        sex: 'male',
        birth_date: '1996-12-11',
        height_cm: 180,
        weight_kg: 80,
        activity: 'moderate',
        goal: { type: 'lose_fat', goal_weight_kg: 75, goal_date: '2027-02-05' },
      },
    });
  });

  it('stores imperial input in metric', () => {
    const result = parseProfileForm({
      ...filled,
      units: 'imperial',
      height_ft: '5',
      height_in: '11',
      weight: '176.4',
      goal_weight: '165',
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.profile.height_cm).toBeCloseTo(180.34, 2);
    expect(result.profile.weight_kg).toBeCloseTo(80.01, 2);
    expect(result.profile.goal.goal_weight_kg).toBeCloseTo(74.84, 2);
  });

  it('lists every field still to fill in', () => {
    expect(parseProfileForm(EMPTY_FORM)).toEqual({
      ok: false,
      fields: ['sex', 'birth_date', 'height', 'weight', 'activity', 'goal'],
    });
  });

  it('only needs goal weight and date for fat loss', () => {
    expect(parseProfileForm({ ...filled, goal: 'maintenance', goal_weight: '', goal_date: '' }).ok).toBe(true);
    expect(parseProfileForm({ ...filled, goal_weight: '', goal_date: '' })).toEqual({
      ok: false,
      fields: ['goal_weight', 'goal_date'],
    });
  });
});

describe('profileToTargetInput', () => {
  it('works out age on the given day', () => {
    const result = parseProfileForm(filled);
    if (!result.ok) throw new Error('expected ok');
    expect(profileToTargetInput(result.profile, '2026-12-10').metrics.age_years).toBe(29);
    expect(profileToTargetInput(result.profile, '2026-12-11').metrics.age_years).toBe(30);
  });
});

describe('profileToForm and switchUnits', () => {
  const profile: Profile = {
    units: 'imperial',
    sex: 'female',
    birth_date: '1990-03-04',
    height_cm: 165,
    weight_kg: 70,
    activity: 'light',
    goal: { type: 'lose_fat', goal_weight_kg: 65, goal_date: '2027-06-30' },
  };

  it('fills the form in the profile’s units', () => {
    const form = profileToForm(profile);
    expect(form.birth_date).toBe('04/03/1990');
    expect(form.height_ft).toBe('5');
    expect(form.height_in).toBe('5');
    expect(form.weight).toBe('154.3');
    expect(form.goal_date).toBe('30/06/2027');
    expect(form.custom).toBeNull();
  });

  it('fills a saved custom target back into the form', () => {
    const form = profileToForm({ ...profile, custom: { target_kcal: 1800, macros: { protein_g: 140, fat_g: 60, carbs_g: 175 } } });
    expect(form.custom).toEqual({ kcal: '1800', protein_g: '140', fat_g: '60', carbs_g: '175' });
  });

  it('converts typed values when the units change', () => {
    const metric = switchUnits(profileToForm(profile), 'metric');
    expect(metric.units).toBe('metric');
    expect(metric.height_cm).toBe('165');
    expect(metric.weight).toBe('70');
    expect(metric.goal_weight).toBe('65');
  });

  it('leaves fields it cannot read alone', () => {
    const form = switchUnits({ ...EMPTY_FORM, weight: 'abc' }, 'imperial');
    expect(form.weight).toBe('abc');
  });
});
