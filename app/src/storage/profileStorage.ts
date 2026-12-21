// The profile that earlier versions of the app (before sign-in) saved on the
// phone. It now lives on the backend; this only reads the old copy once, so
// nobody has to type their details in again.

import AsyncStorage from '@react-native-async-storage/async-storage';

import type { Macros } from '../logic/macros';
import type { Profile } from '../logic/profile';

const PROFILE_KEY = 'eatofall.profile.v1';

/** The old format kept custom macros under `custom`. */
type OldProfile = Omit<Profile, 'custom_macros'> & { custom?: { macros: Macros } };

export async function loadPhoneProfile(): Promise<Profile | null> {
  const json = await AsyncStorage.getItem(PROFILE_KEY);
  if (json === null) return null;
  const { custom, ...profile } = JSON.parse(json) as OldProfile;
  return { ...profile, custom_macros: custom?.macros ?? null };
}

export async function clearPhoneProfile(): Promise<void> {
  await AsyncStorage.removeItem(PROFILE_KEY);
}
