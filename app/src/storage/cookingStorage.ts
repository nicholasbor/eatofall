// Ticked ingredients and the cooking step, kept on this phone only.

import AsyncStorage from '@react-native-async-storage/async-storage';

import { NOT_STARTED, withCooking, type Cooking, type CookingRecord } from '../logic/cooking';

const KEY = 'eatofall.cooking.v1';

async function loadAll(userId: string): Promise<CookingRecord> {
  const json = await AsyncStorage.getItem(KEY);
  if (json === null) return {};
  const saved = JSON.parse(json) as { userId: string; recipes: CookingRecord };
  return saved.userId === userId ? saved.recipes : {};
}

export async function loadCooking(userId: string, recipeId: number): Promise<Cooking> {
  await lastSave; // so a screen that opens straight after a change sees it
  return (await loadAll(userId))[recipeId] ?? NOT_STARTED;
}

// Saves wait for the one before, because each reads the whole record, changes
// one recipe and writes it back. Two at once would lose a change.
let lastSave: Promise<void> = Promise.resolve();

/** Saves one recipe's progress; null forgets it. */
export function saveCooking(userId: string, recipeId: number, cooking: Cooking | null): Promise<void> {
  const save = lastSave.then(async () => {
    const recipes = withCooking(await loadAll(userId).catch(() => ({})), recipeId, cooking, Date.now());
    await AsyncStorage.setItem(KEY, JSON.stringify({ userId, recipes }));
  });
  lastSave = save.catch(() => undefined); // one failed save doesn't block the next
  return lastSave;
}

export async function clearCooking(): Promise<void> {
  await lastSave;
  await AsyncStorage.removeItem(KEY);
}
