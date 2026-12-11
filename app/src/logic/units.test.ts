import { describe, expect, it } from '@jest/globals';

import { cmToFeetInches, feetInchesToCm, formatHeight, formatWeight, kgToLb, lbToKg } from './units';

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

describe('imperial input', () => {
  it('converts pounds to kilograms exactly', () => {
    expect(lbToKg(1)).toBe(0.45359237);
    expect(lbToKg(176.37)).toBeCloseTo(80, 2);
  });

  it('converts feet and inches to centimetres and back', () => {
    expect(feetInchesToCm(5, 11)).toBeCloseTo(180.34, 2);
    expect(cmToFeetInches(180)).toEqual({ feet: 5, inches: 11 });
    expect(cmToFeetInches(182.88)).toEqual({ feet: 6, inches: 0 });
  });

  it('formats height for display', () => {
    expect(formatHeight(180, 'metric')).toBe('180 cm');
    expect(formatHeight(180, 'imperial')).toBe('5 ft 11 in');
  });
});
