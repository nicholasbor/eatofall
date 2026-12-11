// The app's light/dark setting. 'system' follows the phone.

export type ThemePreference = 'system' | 'light' | 'dark';

const ORDER: ThemePreference[] = ['system', 'light', 'dark'];

/** Tapping the toggle steps System → Light → Dark → System. */
export function nextThemePreference(current: ThemePreference): ThemePreference {
  return ORDER[(ORDER.indexOf(current) + 1) % ORDER.length];
}

/** Reads a stored value, falling back to 'system' for anything unexpected. */
export function parseThemePreference(value: string | null): ThemePreference {
  return value === 'light' || value === 'dark' || value === 'system' ? value : 'system';
}

/** The value React Native's Appearance.setColorScheme expects ('unspecified' = follow the phone). */
export function toColorSchemeOverride(preference: ThemePreference): 'light' | 'dark' | 'unspecified' {
  return preference === 'system' ? 'unspecified' : preference;
}

export const THEME_LABELS: Record<ThemePreference, string> = {
  system: 'Match phone',
  light: 'Light',
  dark: 'Dark',
};
