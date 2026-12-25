// The choices on the food preferences screen, and how picking one changes the lists.

import type { Preferences } from '../api';

/** The food group tags from the database, in the user's words. */
export const FOOD_GROUPS: { value: string; label: string }[] = [
  { value: 'lactose', label: 'Lactose' },
  { value: 'dairy', label: 'Dairy' },
  { value: 'gluten', label: 'Gluten' },
  { value: 'egg', label: 'Egg' },
  { value: 'peanut', label: 'Peanut' },
  { value: 'tree_nut', label: 'Tree nuts' },
  { value: 'soy', label: 'Soy' },
  { value: 'sesame', label: 'Sesame' },
  { value: 'fish', label: 'Fish' },
  { value: 'shellfish', label: 'Shellfish' },
  { value: 'meat', label: 'All meat' },
  { value: 'red_meat', label: 'Red meat' },
  { value: 'pork', label: 'Pork' },
  { value: 'poultry', label: 'Poultry' },
  { value: 'alcohol', label: 'Alcohol' },
];

export const CUISINES = [
  'Australian', 'Chinese', 'French', 'Greek', 'Indian', 'Indonesian', 'Italian', 'Japanese',
  'Korean', 'Mediterranean', 'Mexican', 'Middle Eastern', 'Thai', 'Vietnamese',
].map((name) => ({ value: name, label: name }));

/** Adds the value if it's missing, removes it if it's there. */
export function toggle(list: string[], value: string): string[] {
  return list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
}

/** Picks or unpicks a cuisine. It can't be liked and avoided at once, so it leaves the other list. */
export function toggleCuisine(p: Preferences, kind: 'cuisine_like' | 'cuisine_dislike', cuisine: string): Preferences {
  const other = kind === 'cuisine_like' ? 'cuisine_dislike' : 'cuisine_like';
  return { ...p, [kind]: toggle(p[kind], cuisine), [other]: p[other].filter((c) => c !== cuisine) };
}

/** The food group a typed word names ("dairy", "Tree nuts"), or null. A group covers far more than its name. */
export function groupNamed(typed: string): { value: string; label: string } | null {
  const plain = (text: string) => text.trim().toLowerCase().replace(/^all /, '').replace(/s$/, '');
  return FOOD_GROUPS.find((group) => plain(group.label) === plain(typed)) ?? null;
}

/** Adds a typed food, ignoring blanks and repeats. */
export function addExcludedFood(p: Preferences, typed: string): Preferences {
  const food = typed.trim().toLowerCase();
  if (food === '' || p.exclude_food.includes(food)) return p;
  return { ...p, exclude_food: [...p.exclude_food, food] };
}
