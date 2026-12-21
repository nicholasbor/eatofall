// Your own macro targets, instead of the suggested ones.
// Source: docs/calorie-logic.md, section 6 rule 4 and section 7.
//
// You enter protein, fat and carbs in grams; calories are always worked out
// from them (4 / 9 / 4 kcal per gram), so the two can never disagree.
// Those calories are still a hard block outside the safe range: no lower than
// TDEE − max deficit, no higher than TDEE × 1.05 (CLAUDE.md rule 2).

import { checkCustomMacros, type Macros, macrosToKcal, type MacroWarning } from './macros';
import { parseNumber } from './profileForm';
import { isCustomTargetAllowed, type TargetOk } from './target';

/** The custom macro fields as typed, in grams. */
export interface CustomForm {
  protein_g: string;
  fat_g: string;
  carbs_g: string;
}

export type CustomError =
  | { code: 'MACROS_NOT_NUMBERS' }
  | { code: 'KCAL_OUTSIDE_SAFE_RANGE'; kcal: number; min_kcal: number; max_kcal: number };

export type CustomResult =
  | { ok: true; target_kcal: number; macros: Macros; warnings: MacroWarning[] }
  | { ok: false; errors: CustomError[] };

/** The typed macros as numbers, or null if any box isn't a number yet. */
export function parseCustomMacros(form: CustomForm): Macros | null {
  const protein_g = parseNumber(form.protein_g);
  const fat_g = parseNumber(form.fat_g);
  const carbs_g = parseNumber(form.carbs_g);
  if (protein_g === null || fat_g === null || carbs_g === null) return null;
  return { protein_g, fat_g, carbs_g };
}

/** Calories from the typed macros, or null if any box isn't a number yet. */
export function customKcal(form: CustomForm): number | null {
  const macros = parseCustomMacros(form);
  return macros === null ? null : macrosToKcal(macros);
}

/** Checks custom macros: their calories must sit in the safe range. */
export function checkCustomTarget(form: CustomForm, target: TargetOk, weight_kg: number): CustomResult {
  const macros = parseCustomMacros(form);
  if (macros === null) return { ok: false, errors: [{ code: 'MACROS_NOT_NUMBERS' }] };

  const kcal = macrosToKcal(macros);
  if (!isCustomTargetAllowed(target.range, kcal)) {
    return {
      ok: false,
      errors: [
        {
          code: 'KCAL_OUTSIDE_SAFE_RANGE',
          kcal,
          min_kcal: target.range.min_target_kcal,
          max_kcal: target.range.ceiling_kcal,
        },
      ],
    };
  }

  // Low protein or fat is a soft warning only.
  const { warnings } = checkCustomMacros(macros, kcal, weight_kg);
  return { ok: true, target_kcal: kcal, macros, warnings };
}

/** Starting values when the user switches to their own macros: the suggested ones. */
export function customFormFrom(macros: Macros): CustomForm {
  return {
    protein_g: String(Math.round(macros.protein_g)),
    fat_g: String(Math.round(macros.fat_g)),
    carbs_g: String(Math.round(macros.carbs_g)),
  };
}
