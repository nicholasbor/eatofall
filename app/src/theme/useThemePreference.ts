import { useEffect, useState } from 'react';
import { Appearance } from 'react-native';

import { toColorSchemeOverride, type ThemePreference } from '../logic/themePreference';
import { loadThemePreference, saveThemePreference } from '../storage/settingsStorage';

/** Applies a preference to the whole app, native parts (keyboard, bars) included. */
export function applyThemePreference(preference: ThemePreference): void {
  // useColorScheme() (and so useTheme()) follows this override.
  Appearance.setColorScheme(toColorSchemeOverride(preference));
}

/** Loads the saved preference once and applies it. Call at app start. */
export async function restoreThemePreference(): Promise<void> {
  applyThemePreference(await loadThemePreference());
}

/**
 * The current preference and a function that changes it.
 * A custom hook is just a function starting with "use" that calls other
 * hooks, so several screens can share this logic.
 */
export function useThemePreference(): { preference: ThemePreference; setPreference: (next: ThemePreference) => void } {
  const [preference, setCurrent] = useState<ThemePreference>('system');

  useEffect(() => {
    loadThemePreference()
      .then(setCurrent)
      .catch(() => undefined);
  }, []);

  function setPreference(next: ThemePreference) {
    setCurrent(next);
    applyThemePreference(next);
    saveThemePreference(next).catch(() => undefined); // not saved = resets next launch; harmless
  }

  return { preference, setPreference };
}
