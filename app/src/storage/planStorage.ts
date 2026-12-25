// A copy of today's meals on the phone, so the plan and its recipes can be read
// with no internet. The backend's copy is the real one; this is only a cache.

import AsyncStorage from '@react-native-async-storage/async-storage';

import type { MealPlan, Recipe } from '../api';
import type { IsoDate } from '../logic/target';

const PLAN_KEY = 'eatofall.plan.v1';

interface CachedPlan {
  userId: string;
  plan: MealPlan;
}

async function load(userId: string): Promise<MealPlan | null> {
  const json = await AsyncStorage.getItem(PLAN_KEY);
  if (json === null) return null;
  const cached = JSON.parse(json) as CachedPlan;
  return cached.userId === userId ? cached.plan : null;
}

/** The saved copy, but only if it's this user's plan for this day. */
export async function loadCachedPlan(userId: string, date: IsoDate): Promise<MealPlan | null> {
  const plan = await load(userId);
  return plan?.plan_date === date ? plan : null;
}

/** One recipe from the saved plan, or null if it isn't in there. */
export async function loadCachedRecipe(userId: string, recipeId: number): Promise<Recipe | null> {
  const plan = await load(userId);
  return plan?.meals.find((meal) => meal.recipe.recipe_id === recipeId)?.recipe ?? null;
}

/** Keeps the day's plan, replacing the last one. */
export async function cachePlan(userId: string, plan: MealPlan): Promise<void> {
  await AsyncStorage.setItem(PLAN_KEY, JSON.stringify({ userId, plan } satisfies CachedPlan));
}

export async function clearCachedPlan(): Promise<void> {
  await AsyncStorage.removeItem(PLAN_KEY);
}
