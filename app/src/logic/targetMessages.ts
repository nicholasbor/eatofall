// Plain-English (Australian) wording for the calculator's results.
// Kept apart from the screen so the wording can be tested and reused.

import type { CustomError } from './customTarget';
import type { MacroWarning } from './macros';
import type { DailyTarget } from './profile';
import { FormField, formatAuDate } from './profileForm';
import { TargetError } from './target';
import { formatWeight, UnitSystem } from './units';

/** 2068.6 → '2,069'. Written by hand so it doesn't depend on the phone's locale data. */
export function formatKcal(kcal: number): string {
  return String(Math.round(kcal)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

const FIELD_LABELS: Record<FormField, string> = {
  sex: 'sex',
  birth_date: 'date of birth (DD/MM/YYYY)',
  height: 'height',
  weight: 'current weight',
  activity: 'activity level',
  goal: 'goal',
  goal_weight: 'goal weight',
  goal_date: 'goal date (DD/MM/YYYY)',
};

export function missingFieldsMessage(fields: FormField[]): string {
  return `To see your target, fill in: ${fields.map((f) => FIELD_LABELS[f]).join(', ')}.`;
}

/** One sentence per blocked rule. */
export function targetErrorMessage(error: TargetError, units: UnitSystem): string {
  switch (error.code) {
    case 'INVALID_METRICS':
      return {
        age_years: 'Check your date of birth.',
        height_cm: 'Check your height: it should be between 100 and 250 cm.',
        weight_kg: 'Check your weight: it should be between 30 and 300 kg.',
      }[error.field];
    case 'UNDER_18':
      return 'EATOFALL is for adults. The formulas and healthy ranges it uses are only valid from age 18.';
    case 'UNDERWEIGHT':
      return 'You’re below a healthy weight for your height, so eating less than you burn isn’t safe. Choose Maintenance instead.';
    case 'GOAL_WEIGHT_MISSING':
      return 'Add a goal weight.';
    case 'GOAL_DATE_MISSING':
      return 'Add a goal date.';
    case 'GOAL_WEIGHT_NOT_BELOW_CURRENT':
      return 'Your goal weight needs to be below your current weight. To hold your weight, choose Maintenance.';
    case 'GOAL_BMI_TOO_LOW':
      return `That goal is below a healthy weight for your height. The lowest goal you can set is ${formatWeight(
        Math.ceil(error.min_goal_weight_kg * 10) / 10,
        units,
      )} (a BMI of 18.5).`;
    case 'GOAL_DATE_NOT_IN_FUTURE':
      return 'Your goal date needs to be after today.';
    case 'GOAL_DATE_TOO_SOON':
      return error.earliest_safe_date === null
        ? 'Your body already uses close to the minimum safe intake, so a calorie deficit isn’t safe. Try Body recomposition or Maintenance instead.'
        : `That date needs a deficit of ${formatKcal(error.required_deficit_kcal)} kcal a day, ` +
            `more than your safe maximum of ${formatKcal(error.max_deficit_kcal)}. ` +
            `The earliest safe date is ${formatAuDate(error.earliest_safe_date)}.`;
  }
}

/** Why a saved goal has no safe target today, in plain words. */
export function blockedMessage(errors: Extract<DailyTarget, { ok: false }>['errors'], units: UnitSystem): string {
  return errors
    .map((error) =>
      error.code === 'CUSTOM_OUTSIDE_SAFE_RANGE'
        ? `Your own macros no longer fit your safe range of ${formatKcal(error.min_kcal)} to ${formatKcal(error.max_kcal)} kcal a day.`
        : targetErrorMessage(error, units),
    )
    .join(' ');
}

export function customErrorMessage(error: CustomError): string {
  switch (error.code) {
    case 'MACROS_NOT_NUMBERS':
      return 'Enter protein, fat and carbs in grams.';
    case 'KCAL_OUTSIDE_SAFE_RANGE':
      return `These macros come to ${formatKcal(error.kcal)} kcal. Adjust them to land between ${formatKcal(error.min_kcal)} and ${formatKcal(error.max_kcal)} kcal, the safe range for your body and activity.`;
  }
}

export function macroWarningMessage(warning: MacroWarning): string {
  return warning === 'PROTEIN_LOW'
    ? 'That’s less protein than the usual minimum of 0.8 g per kg of body weight.'
    : 'That’s less than 20% of calories from fat, the usual minimum.';
}
