import { describe, expect, it } from '@jest/globals';

import { formatWeight, kgToLb } from './units';

describe('kgToLb', () => {
  it('converts kilograms to pounds', () => {
    expect(kgToLb(1)).toBeCloseTo(2.2046, 4);
    expect(kgToLb(0)).toBe(0);
  });
});

describe('formatWeight', () => {
  it('shows kilograms for metric display', () => {
    expect(formatWeight(80, 'metric')).toBe('80.0 kg');
  });

  it('converts to pounds for imperial display', () => {
    expect(formatWeight(80, 'imperial')).toBe('176.4 lb');
  });
});
