// Turns what the user typed on the profile screen into metric numbers, and back.
// The screen keeps every field as text while the user types; this file does the
// parsing, so it can be unit tested without a phone.

import type { CustomForm } from './customTarget';
import { ActivityLevel, Sex } from './energy';
import type { Macros } from './macros';
import { ageOnDate, GoalInput, GoalType, IsoDate, TargetInput } from './target';
import { cmToFeetInches, feetInchesToCm, kgToLb, lbToKg, UnitSystem } from './units';

/** The profile as stored on the phone. Always metric (CLAUDE.md rule 7). */
export interface Profile {
  units: UnitSystem;
  sex: Sex;
  birth_date: IsoDate;
  height_cm: number;
  weight_kg: number;
  activity: ActivityLevel;
  goal: GoalInput;
  /** Set when the user chose their own target instead of the suggested one. */
  custom?: { target_kcal: number; macros: Macros };
}

/** The profile screen's fields, as typed. Weights and heights are in `units`. */
export interface ProfileForm {
  units: UnitSystem;
  sex: Sex | null;
  /** DD/MM/YYYY */
  birth_date: string;
  height_cm: string;
  height_ft: string;
  height_in: string;
  weight: string;
  activity: ActivityLevel | null;
  goal: GoalType | null;
  goal_weight: string;
  /** DD/MM/YYYY */
  goal_date: string;
  /** null = use the suggested target; otherwise the user's own. */
  custom: CustomForm | null;
}

export type FormField = 'sex' | 'birth_date' | 'height' | 'weight' | 'activity' | 'goal' | 'goal_weight' | 'goal_date';

export type FormResult = { ok: true; profile: Profile } | { ok: false; fields: FormField[] };

export const EMPTY_FORM: ProfileForm = {
  units: 'metric',
  sex: null,
  birth_date: '',
  height_cm: '',
  height_ft: '',
  height_in: '',
  weight: '',
  activity: null,
  goal: null,
  goal_weight: '',
  goal_date: '',
  custom: null,
};

/** '11/12/2026' → '2026-12-11'. Returns null if it isn't a real date. */
export function parseAuDate(text: string): IsoDate | null {
  const match = /^\s*(\d{1,2})\/(\d{1,2})\/(\d{4})\s*$/.exec(text);
  if (!match) return null;
  const [d, m, y] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = new Date(Date.UTC(y, m - 1, d));
  // Date.UTC rolls 31/02 over to 3 March; reject anything that rolled.
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return null;
  return date.toISOString().slice(0, 10);
}

/**
 * Adds the slashes while a date is typed: '1' → '1', '111' → '11/1',
 * '11122026' → '11/12/2026'. A slash appears only once the next digit is
 * typed, so backspace works naturally. Anything but digits is ignored.
 */
export function formatDateInput(text: string): string {
  const digits = text.replace(/\D/g, '').slice(0, 8);
  if (digits.length <= 2) return digits;
  if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
}

/** '2026-12-11' → '11/12/2026'. */
export function formatAuDate(date: IsoDate): string {
  const [y, m, d] = date.split('-');
  return `${d}/${m}/${y}`;
}

/** A positive number, accepting a comma as the decimal mark. Null if not. */
export function parseNumber(text: string): number | null {
  const trimmed = text.trim().replace(',', '.');
  if (!/^\d+(\.\d+)?$/.test(trimmed)) return null;
  return Number(trimmed);
}

function parseHeightCm(form: ProfileForm): number | null {
  if (form.units === 'metric') return parseNumber(form.height_cm);
  const feet = parseNumber(form.height_ft);
  const inches = form.height_in.trim() === '' ? 0 : parseNumber(form.height_in);
  if (feet === null || inches === null) return null;
  return feetInchesToCm(feet, inches);
}

function parseWeightKg(text: string, units: UnitSystem): number | null {
  const value = parseNumber(text);
  if (value === null) return null;
  return units === 'imperial' ? lbToKg(value) : value;
}

/** Checks every field is filled in and readable, and converts to metric. */
export function parseProfileForm(form: ProfileForm): FormResult {
  const fields: FormField[] = [];
  const birth_date = parseAuDate(form.birth_date);
  const height_cm = parseHeightCm(form);
  const weight_kg = parseWeightKg(form.weight, form.units);

  if (form.sex === null) fields.push('sex');
  if (birth_date === null) fields.push('birth_date');
  if (height_cm === null) fields.push('height');
  if (weight_kg === null) fields.push('weight');
  if (form.activity === null) fields.push('activity');
  if (form.goal === null) fields.push('goal');

  let goal: GoalInput | null = form.goal === null ? null : { type: form.goal };
  if (form.goal === 'lose_fat') {
    const goal_weight_kg = parseWeightKg(form.goal_weight, form.units);
    const goal_date = parseAuDate(form.goal_date);
    if (goal_weight_kg === null) fields.push('goal_weight');
    if (goal_date === null) fields.push('goal_date');
    goal = { type: 'lose_fat', goal_weight_kg: goal_weight_kg ?? undefined, goal_date: goal_date ?? undefined };
  }

  if (
    fields.length > 0 ||
    form.sex === null ||
    birth_date === null ||
    height_cm === null ||
    weight_kg === null ||
    form.activity === null ||
    goal === null
  ) {
    return { ok: false, fields };
  }

  return {
    ok: true,
    profile: { units: form.units, sex: form.sex, birth_date, height_cm, weight_kg, activity: form.activity, goal },
  };
}

/** The calculator's input for a saved profile on a given day. */
export function profileToTargetInput(profile: Profile, today: IsoDate): TargetInput {
  return {
    metrics: {
      sex: profile.sex,
      age_years: ageOnDate(profile.birth_date, today),
      height_cm: profile.height_cm,
      weight_kg: profile.weight_kg,
      activity: profile.activity,
    },
    goal: profile.goal,
    today,
  };
}

/** Rounds for an input box: whole cm, one decimal for weights. */
function weightText(weight_kg: number | undefined, units: UnitSystem): string {
  if (weight_kg === undefined) return '';
  const value = units === 'imperial' ? kgToLb(weight_kg) : weight_kg;
  return String(Math.round(value * 10) / 10);
}

/** Fills the form from a saved profile, in the profile's display units. */
export function profileToForm(profile: Profile): ProfileForm {
  const { feet, inches } = cmToFeetInches(profile.height_cm);
  return {
    units: profile.units,
    sex: profile.sex,
    birth_date: formatAuDate(profile.birth_date),
    height_cm: String(Math.round(profile.height_cm)),
    height_ft: String(feet),
    height_in: String(inches),
    weight: weightText(profile.weight_kg, profile.units),
    activity: profile.activity,
    goal: profile.goal.type,
    goal_weight: weightText(profile.goal.goal_weight_kg, profile.units),
    goal_date: profile.goal.goal_date ? formatAuDate(profile.goal.goal_date) : '',
    custom: profile.custom
      ? {
          kcal: String(Math.round(profile.custom.target_kcal)),
          protein_g: String(Math.round(profile.custom.macros.protein_g)),
          fat_g: String(Math.round(profile.custom.macros.fat_g)),
          carbs_g: String(Math.round(profile.custom.macros.carbs_g)),
        }
      : null,
  };
}

/**
 * Switches the form between metric and imperial, converting what's typed so
 * the user doesn't have to re-enter it. Fields that don't parse are kept as-is.
 */
export function switchUnits(form: ProfileForm, units: UnitSystem): ProfileForm {
  if (form.units === units) return form;
  const height_cm = parseHeightCm(form);
  const weight_kg = parseWeightKg(form.weight, form.units);
  const goal_weight_kg = parseWeightKg(form.goal_weight, form.units);
  const next: ProfileForm = { ...form, units };
  if (height_cm !== null) {
    const { feet, inches } = cmToFeetInches(height_cm);
    next.height_cm = String(Math.round(height_cm));
    next.height_ft = String(feet);
    next.height_in = String(inches);
  }
  if (weight_kg !== null) next.weight = weightText(weight_kg, units);
  if (goal_weight_kg !== null) next.goal_weight = weightText(goal_weight_kg, units);
  return next;
}
