import { describe, expect, it } from '@jest/globals';

import { nextThemePreference, parseThemePreference, toColorSchemeOverride } from './themePreference';

describe('theme preference', () => {
  it('cycles System → Light → Dark → System', () => {
    expect(nextThemePreference('system')).toBe('light');
    expect(nextThemePreference('light')).toBe('dark');
    expect(nextThemePreference('dark')).toBe('system');
  });

  it('falls back to system for missing or unknown stored values', () => {
    expect(parseThemePreference(null)).toBe('system');
    expect(parseThemePreference('purple')).toBe('system');
    expect(parseThemePreference('dark')).toBe('dark');
  });

  it('maps system to "unspecified" so the phone decides', () => {
    expect(toColorSchemeOverride('system')).toBe('unspecified');
    expect(toColorSchemeOverride('dark')).toBe('dark');
  });
});
