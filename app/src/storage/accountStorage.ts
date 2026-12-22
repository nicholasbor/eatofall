// A copy of the account on the phone, so the target still shows with no
// internet. The backend's copy is the real one; this is only a cache.

import AsyncStorage from '@react-native-async-storage/async-storage';

import type { Account } from '../api';

const ACCOUNT_KEY = 'eatofall.account.v1';

/** The saved copy, but only if it belongs to this user. */
export async function loadCachedAccount(userId: string): Promise<Account | null> {
  const json = await AsyncStorage.getItem(ACCOUNT_KEY);
  if (json === null) return null;
  const cached = JSON.parse(json) as { userId: string; account: Account };
  return cached.userId === userId ? cached.account : null;
}

export async function cacheAccount(userId: string, account: Account): Promise<void> {
  await AsyncStorage.setItem(ACCOUNT_KEY, JSON.stringify({ userId, account }));
}

export async function clearCachedAccount(): Promise<void> {
  await AsyncStorage.removeItem(ACCOUNT_KEY);
}
