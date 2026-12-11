// App settings saved on the phone. Like profileStorage.ts, this is the only
// file that touches on-device storage for settings.

import AsyncStorage from '@react-native-async-storage/async-storage';

import { parseThemePreference, type ThemePreference } from '../logic/themePreference';

const THEME_KEY = 'eatofall.theme.v1';

export async function loadThemePreference(): Promise<ThemePreference> {
  return parseThemePreference(await AsyncStorage.getItem(THEME_KEY));
}

export async function saveThemePreference(preference: ThemePreference): Promise<void> {
  await AsyncStorage.setItem(THEME_KEY, preference);
}
