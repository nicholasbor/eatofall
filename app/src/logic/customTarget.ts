// Your own calorie and macro targets, instead of the suggested ones.
// Source: docs/calorie-logic.md, section 6 rule 4 and section 7.
//
// A custom target is still a hard block outside the safe range: it can't go
// below TDEE − max deficit or above TDEE × 1.05 (CLAUDE.md rule 2).

import { carbsToFill, checkCustomMacros, Macros, MacroWarning } from './macros';
import { parseNumber } from './profileForm';
import { isCustomTargetAllowed, TargetOk } from './target';

/** The custom target fields as typed (grams for macros). */
export interface CustomForm {
  kcal: string;
  protein_g: string;
  fat_g: string;
  carbs_g: string;
}

export type CustomError =
  | { code: 'KCAL_NOT_A_NUMBER' }
  | { code: 'KCAL_OUTSIDE_SAFE_RANGE'; min_kcal: number; max_kcal: number }
  | { code: 'MACROS_NOT_NUMBERS' }
  | { code: 'MACROS_DONT_ADD_UP'; macros_kcal: number; target_kcal: number };

export type CustomResult =
  | { ok: true; target_kcal: number; macros: Macros; warnings: MacroWarning[] }
  | { ok: false; errors: CustomError[] };

/** Checks a custom target and macros against the safe range and each other. */
export function checkCustomTarget(form: CustomForm, target: TargetOk, weight_kg: number): CustomResult {
  const kcal = parseNumber(form.kcal);
  if (kcal === null) return { ok: false, errors: [{ code: 'KCAL_NOT_A_NUMBER' }] };

  const errors: CustomError[] = [];
  if (!isCustomTargetAllowed(target.range, kcal)) {
    errors.push({
      code: 'KCAL_OUTSIDE_SAFE_RANGE',
      min_kcal: target.range.min_target_kcal,
      max_kcal: target.range.ceiling_kcal,
    });
  }

  const protein_g = parseNumber(form.protein_g);
  const fat_g = parseNumber(form.fat_g);
  const carbs_g = parseNumber(form.carbs_g);
  if (protein_g === null || fat_g === null || carbs_g === null) {
    errors.push({ code: 'MACROS_NOT_NUMBERS' });
    return { ok: false, errors };
  }

  const macros = { protein_g, fat_g, carbs_g };
  const check = checkCustomMacros(macros, kcal, weight_kg);
  if (!check.ok) errors.push({ code: 'MACROS_DONT_ADD_UP', macros_kcal: check.total_kcal, target_kcal: kcal });

  return errors.length > 0 ? { ok: false, errors } : { ok: true, target_kcal: kcal, macros, warnings: check.warnings };
}

/**
 * Section 7: "When protein or fat changes, the app adjusts carbs to keep the
 * total." Returns the form with carbs refilled, or unchanged if the calories,
 * protein or fat can't be read yet.
 */
export function refillCarbs(form: CustomForm): CustomForm {
  const kcal = parseNumber(form.kcal);
  const protein_g = parseNumber(form.protein_g);
  const fat_g = parseNumber(form.fat_g);
  if (kcal === null || protein_g === null || fat_g === null) return form;
  return { ...form, carbs_g: String(Math.round(carbsToFill(kcal, protein_g, fat_g))) };
}

/** Starting values when the user switches to a custom target: the suggested ones. */
export function customFormFrom(target_kcal: number, macros: Macros): CustomForm {
  return {
    kcal: String(Math.round(target_kcal)),
    protein_g: String(Math.round(macros.protein_g)),
    fat_g: String(Math.round(macros.fat_g)),
    carbs_g: String(Math.round(macros.carbs_g)),
  };
}
