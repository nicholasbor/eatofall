import { describe, expect, it } from '@jest/globals';

import { parseThemePreference, toColorSchemeOverride } from './themePreference';

describe('theme preference', () => {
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
