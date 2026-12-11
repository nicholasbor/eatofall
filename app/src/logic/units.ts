// Unit conversion helpers. Everything is stored in metric (CLAUDE.md rule 7);
// these convert to imperial for display only.

export type UnitSystem = 'metric' | 'imperial';

export const LB_PER_KG = 2.20462262;

export function kgToLb(weight_kg: number): number {
  return weight_kg * LB_PER_KG;
}

export function formatWeight(weight_kg: number, units: UnitSystem): string {
  if (units === 'imperial') {
    return `${kgToLb(weight_kg).toFixed(1)} lb`;
  }
  return `${weight_kg.toFixed(1)} kg`;
}

// Exact factors from docs/calorie-logic.md.
export const KG_PER_LB = 0.45359237;
export const CM_PER_IN = 2.54;

export function lbToKg(weight_lb: number): number {
  return weight_lb * KG_PER_LB;
}

export function feetInchesToCm(feet: number, inches: number): number {
  return (feet * 12 + inches) * CM_PER_IN;
}

/** Splits a height into whole feet and inches (rounded to the nearest inch). */
export function cmToFeetInches(height_cm: number): { feet: number; inches: number } {
  const totalInches = Math.round(height_cm / CM_PER_IN);
  return { feet: Math.floor(totalInches / 12), inches: totalInches % 12 };
}

export function formatHeight(height_cm: number, units: UnitSystem): string {
  if (units === 'imperial') {
    const { feet, inches } = cmToFeetInches(height_cm);
    return `${feet} ft ${inches} in`;
  }
  return `${Math.round(height_cm)} cm`;
}
