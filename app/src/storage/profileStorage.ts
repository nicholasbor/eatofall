// Saves the profile on the phone itself (M1 works offline, with no backend).
// From M4 the profile moves to the backend through src/api.ts; this file is
// the only place that touches on-device storage, so that swap stays small.
//
// AsyncStorage is a simple key-value store on the phone: think of a one-table
// database with a key column and a text column. We store the profile as JSON.

import AsyncStorage from '@react-native-async-storage/async-storage';

import type { Profile } from '../logic/profileForm';

const PROFILE_KEY = 'eatofall.profile.v1';

/** The saved profile, or null if there isn't one yet. */
export async function loadProfile(): Promise<Profile | null> {
  const json = await AsyncStorage.getItem(PROFILE_KEY);
  return json === null ? null : (JSON.parse(json) as Profile);
}

export async function saveProfile(profile: Profile): Promise<void> {
  await AsyncStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
}
