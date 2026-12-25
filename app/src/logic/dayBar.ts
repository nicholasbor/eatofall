// The day bar on Today: one bar split by meal, sized by calories.

import type { Slot } from '../api';
import { slotLabel } from './recipes';

/** The space between two parts of the bar, in dp. */
export const BAR_GAP = 3;
/** Even a tiny snack stays wide enough to see and to hold a short label. */
export const MIN_PART_WIDTH = 18;
/** Measured in Schibsted Grotesk: "Snack" and "Lunch" have the widest letters, 0.6 of their height. */
const LETTER_WIDTH = 0.62;

export interface BarPart {
  slot: Slot;
  position: number;
  kcal: number;
}

export interface SizedPart extends BarPart {
  width: number;
  /** The meal's name, or its short form ("S2") when the name doesn't fit under the part. */
  label: string;
}

/**
 * Splits `barWidth` between the meals by their calories, and picks the label
 * that fits under each one. `fontSize` is the label's size after the phone's
 * own text-size setting.
 */
export function sizeParts(parts: BarPart[], barWidth: number, fontSize: number): SizedPart[] {
  if (parts.length === 0 || barWidth <= 0) return [];
  const free = barWidth - BAR_GAP * (parts.length - 1) - MIN_PART_WIDTH * parts.length;
  const total = parts.reduce((sum, part) => sum + part.kcal, 0);
  const snacks = parts.filter((part) => part.slot === 'snack').length;
  return parts.map((part) => {
    // Everyone gets the smallest width; the rest is shared out by calories
    const width = MIN_PART_WIDTH + (total > 0 ? (Math.max(0, free) * part.kcal) / total : 0);
    const name = slotLabel(part.slot, part.position, snacks);
    const short = name.charAt(0) + (part.slot === 'snack' && snacks > 1 ? part.position : '');
    return { ...part, width, label: name.length * fontSize * LETTER_WIDTH <= width ? name : short };
  });
}
