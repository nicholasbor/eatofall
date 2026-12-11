import { useEffect, useState } from 'react';
import { Appearance } from 'react-native';

import { nextThemePreference, toColorSchemeOverride, type ThemePreference } from '../logic/themePreference';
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
 * The current preference and a function that moves to the next one.
 * A custom hook is just a function starting with "use" that calls other
 * hooks, so several screens can share this logic.
 */
export function useThemePreference(): { preference: ThemePreference; cycle: () => void } {
  const [preference, setPreference] = useState<ThemePreference>('system');

  useEffect(() => {
    loadThemePreference()
      .then(setPreference)
      .catch(() => undefined);
  }, []);

  function cycle() {
    const next = nextThemePreference(preference);
    setPreference(next);
    applyThemePreference(next);
    saveThemePreference(next).catch(() => undefined); // not saved = resets next launch; harmless
  }

  return { preference, cycle };
}
