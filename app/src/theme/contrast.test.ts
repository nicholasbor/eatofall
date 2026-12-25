import { describe, expect, it } from '@jest/globals';

import { contrastRatio } from './contrast';
import { darkColors, lightColors, type ColorScheme } from './tokens';

describe('contrastRatio', () => {
  it('is 21 for black on white, in either order', () => {
    expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 5);
    expect(contrastRatio('#FFFFFF', '#000')).toBeCloseTo(21, 5);
  });

  it('is 1 for a colour on itself', () => {
    expect(contrastRatio('#4A6580', '#4a6580')).toBeCloseTo(1, 5);
  });

  it('rejects values that are not hex colours', () => {
    expect(() => contrastRatio('slate', '#FFFFFF')).toThrow('Not a hex colour');
  });
});

// Text that must meet WCAG AA for normal text (4.5:1) in both themes.
const textPairs: [keyof ColorScheme, keyof ColorScheme][] = [
  ['onBackground', 'background'],
  ['onBackground', 'surface'],
  ['onBackground', 'surfaceVariant'],
  ['onSurfaceMuted', 'background'],
  ['onSurfaceMuted', 'surface'],
  ['onSurfaceMuted', 'surfaceVariant'],
  ['primary', 'background'],
  ['primary', 'surface'],
  ['primary', 'surfaceVariant'],
  ['onPrimary', 'primary'],
  ['onPrimaryContainer', 'primaryContainer'],
  ['onHeader', 'header'],
  ['primary', 'primaryContainer'],
  ['onAccent', 'accent'],
  ['onAccentContainer', 'accentContainer'],
  ['error', 'background'],
  ['error', 'surface'],
  ['onError', 'error'],
  ['protein', 'background'],
  ['protein', 'surface'],
  ['carbs', 'background'],
  ['carbs', 'surface'],
  ['fat', 'background'],
  ['fat', 'surface'],
];

describe.each([
  ['light', lightColors],
  ['dark', darkColors],
])('%s theme', (_name, colors) => {
  it.each(textPairs)('%s on %s meets WCAG AA (4.5:1)', (fg, bg) => {
    expect(contrastRatio(colors[fg], colors[bg])).toBeGreaterThanOrEqual(4.5);
  });
});
