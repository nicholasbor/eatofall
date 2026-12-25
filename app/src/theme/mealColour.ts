import type { Slot } from '../api';
import type { ColorScheme } from './tokens';

/** A meal's colour in the day bar and beside its row. Always shown with the meal's name. */
export function mealColour(slot: Slot, colors: ColorScheme): string {
  return {
    breakfast: colors.mealBreakfast,
    lunch: colors.mealLunch,
    dinner: colors.mealDinner,
    snack: colors.mealSnack,
  }[slot];
}
