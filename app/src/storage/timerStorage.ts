// Cooking timers, kept on this phone so they survive the app closing.

import AsyncStorage from '@react-native-async-storage/async-storage';

import type { Timer } from '../logic/timers';

const KEY = 'eatofall.timers.v1';
const ASKED_KEY = 'eatofall.timers.asked.v1';

export async function loadTimers(userId: string): Promise<Timer[]> {
  const json = await AsyncStorage.getItem(KEY);
  if (json === null) return [];
  const saved = JSON.parse(json) as { userId: string; timers: Timer[] };
  return saved.userId === userId ? saved.timers : [];
}

export async function saveTimers(userId: string, timers: Timer[]): Promise<void> {
  await AsyncStorage.setItem(KEY, JSON.stringify({ userId, timers }));
}

export async function clearSavedTimers(): Promise<void> {
  await AsyncStorage.removeItem(KEY);
}

/** Whether we've ever asked to send notifications. We ask once, not at every timer. */
export async function wasAskedForNotifications(): Promise<boolean> {
  return (await AsyncStorage.getItem(ASKED_KEY)) !== null;
}

export async function rememberAsked(): Promise<void> {
  await AsyncStorage.setItem(ASKED_KEY, 'yes');
}
