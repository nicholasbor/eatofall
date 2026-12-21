// Protein, fat and carbs for a daily calorie target.
// Source: docs/calorie-logic.md, section 7.

import type { GoalType } from './target.ts';

export const KCAL_PER_G = { protein: 4, carbs: 4, fat: 9 } as const;

/** Protein in grams per kg of body weight, by goal (doc range: 1.6–2.2). */
export const PROTEIN_G_PER_KG: Record<GoalType, number> = {
  lose_fat: 2.0, // high end helps keep muscle in a deficit
  recomposition: 2.2, // the doc says recomposition uses the top of the range
  maintenance: 1.6,
};

/** Share of calories from fat in the default split (doc range: 25–30%). */
export const DEFAULT_FAT_SHARE = 0.25;

export interface Macros {
  protein_g: number;
  fat_g: number;
  carbs_g: number;
}

export function macrosToKcal(m: Macros): number {
  return KCAL_PER_G.protein * m.protein_g + KCAL_PER_G.carbs * m.carbs_g + KCAL_PER_G.fat * m.fat_g;
}

/** Carbs (g) that fill whatever calories protein and fat leave over. Never negative. */
export function carbsToFill(target_kcal: number, protein_g: number, fat_g: number): number {
  const left = target_kcal - KCAL_PER_G.protein * protein_g - KCAL_PER_G.fat * fat_g;
  return Math.max(0, left / KCAL_PER_G.carbs);
}

/** The default split for a goal: protein by body weight, fat by share, carbs the rest. */
export function defaultMacros(target_kcal: number, weight_kg: number, goal: GoalType): Macros {
  const protein_g = PROTEIN_G_PER_KG[goal] * weight_kg;
  const fat_g = (DEFAULT_FAT_SHARE * target_kcal) / KCAL_PER_G.fat;
  return { protein_g, fat_g, carbs_g: carbsToFill(target_kcal, protein_g, fat_g) };
}

/** Converts a % of calories into grams, for users who enter macros as percentages. */
export function percentToGrams(target_kcal: number, percent: number, macro: keyof typeof KCAL_PER_G): number {
  return (target_kcal * (percent / 100)) / KCAL_PER_G[macro];
}

export type MacroWarning = 'PROTEIN_LOW' | 'FAT_LOW';

export interface MacroCheck {
  /** False blocks saving: the macros don't add up to the target within ±5%. */
  ok: boolean;
  total_kcal: number;
  /** Soft warnings: shown to the user, but saving is still allowed. */
  warnings: MacroWarning[];
}

/** Checks custom macros against the target. */
export function checkCustomMacros(m: Macros, target_kcal: number, weight_kg: number): MacroCheck {
  const total = macrosToKcal(m);
  const warnings: MacroWarning[] = [];
  if (m.protein_g < 0.8 * weight_kg) warnings.push('PROTEIN_LOW');
  if (KCAL_PER_G.fat * m.fat_g < 0.2 * target_kcal) warnings.push('FAT_LOW');
  return { ok: Math.abs(total - target_kcal) <= 0.05 * target_kcal, total_kcal: total, warnings };
}
