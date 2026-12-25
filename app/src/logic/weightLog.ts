// The weight log: reading what was typed, and showing how the weight has moved.

import type { WeighIn } from '../api';
import { parseWeightKg } from './profileForm';
import { SAME_WEIGHT_KG } from './profile';
import { formatWeight, type UnitSystem } from './units';

/** The same limits as the backend; anything outside is a typing mistake. */
const MIN_WEIGHT_KG = 30;
const MAX_WEIGHT_KG = 300;

/** The typed weight in kg, or null when it isn't a weight a person can have. */
export function readWeighIn(text: string, units: UnitSystem): number | null {
  const weight_kg = parseWeightKg(text, units);
  return weight_kg !== null && weight_kg >= MIN_WEIGHT_KG && weight_kg <= MAX_WEIGHT_KG ? weight_kg : null;
}

export interface WeighInRow extends WeighIn {
  /** Since the weigh-in before: "Down 0.4 kg", "No change", or null for the first one. */
  change: string | null;
}

/** Adds the change since the weigh-in before. `weights` is newest first. */
export function withChanges(weights: WeighIn[], units: UnitSystem): WeighInRow[] {
  return weights.map((w, i) => {
    const before = weights[i + 1];
    if (!before) return { ...w, change: null };
    const change_kg = w.weight_kg - before.weight_kg;
    // The screen shows one decimal, so anything smaller is no change
    if (Math.abs(change_kg) < SAME_WEIGHT_KG) return { ...w, change: 'No change' };
    return { ...w, change: `${change_kg < 0 ? 'Down' : 'Up'} ${formatWeight(Math.abs(change_kg), units)}` };
  });
}
