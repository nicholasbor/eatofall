// Works out which ingredients the AI may use: the pantry items we found in the
// nutrition database, minus anything the user excludes (CLAUDE.md rule 8).

import { exclusionReason } from "../_shared/exclusion.ts";
import { normaliseName } from "../_shared/names.ts";
import type { Flag, Food, Ingredient, Preferences } from "./types.ts";

/** Always allowed, even when not in the pantry ("plus basics like salt, pepper, water"). */
export const BASICS = ["water", "salt", "black pepper"];

export interface Offer {
  /** What the AI may use, keyed by normalised name. */
  allowed: Map<string, Ingredient>;
  /** Pantry items left out, to show the user. */
  flags: Flag[];
}

/**
 * Builds the list of ingredients to offer the AI.
 * `matches` maps each name (pantry items and basics) to its food, or null
 * when the database had no confident match.
 */
export function buildOffer(
  pantry: string[],
  matches: Map<string, Food | null>,
  prefs: Preferences,
): Offer {
  const allowed = new Map<string, Ingredient>();
  const flags: Flag[] = [];

  const consider = (name: string, basic: boolean) => {
    const key = normaliseName(name);
    if (key === "" || allowed.has(key)) return; // skip blanks and duplicates
    const food = matches.get(name) ?? null;
    if (!food) {
      // No confident match: flag it rather than guess (docs/recipe-generation.md)
      if (!basic) flags.push({ name, reason: "no_match", detail: "Not found in the nutrition database" });
      return;
    }
    const why = exclusionReason(name, food, prefs);
    if (why) {
      if (!basic) flags.push({ name, reason: "excluded", detail: why });
      return;
    }
    allowed.set(key, { name, food, basic });
  };

  pantry.forEach((name) => consider(name, false));
  BASICS.forEach((name) => consider(name, true));
  return { allowed, flags };
}
