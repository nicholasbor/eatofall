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
