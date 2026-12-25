import { describe, expect, it } from '@jest/globals';

import { readWeighIn, withChanges } from './weightLog';

describe('readWeighIn', () => {
  it('reads kilograms and pounds, always as kg', () => {
    expect(readWeighIn('80.5', 'metric')).toBe(80.5);
    expect(readWeighIn(' 80,5 ', 'metric')).toBe(80.5);
    expect(readWeighIn('176.4', 'imperial')).toBeCloseTo(80.01, 2);
  });

  it('refuses text and weights no adult has', () => {
    for (const text of ['', 'eighty', '8', '805', '-80']) expect(readWeighIn(text, 'metric')).toBeNull();
    expect(readWeighIn('60', 'imperial')).toBeNull(); // 27 kg
  });
});

describe('withChanges', () => {
  const weights = [
    { logged_on: '2026-12-25', weight_kg: 79.6 },
    { logged_on: '2026-12-18', weight_kg: 80 },
    { logged_on: '2026-12-11', weight_kg: 80.02 },
    { logged_on: '2026-12-04', weight_kg: 79 },
  ];

  it('says how each weigh-in compares with the one before', () => {
    expect(withChanges(weights, 'metric').map((w) => w.change)).toEqual(['Down 0.4 kg', 'No change', 'Up 1.0 kg', null]);
    expect(withChanges(weights, 'imperial')[0].change).toBe('Down 0.9 lb');
  });

  it('copes with an empty log', () => {
    expect(withChanges([], 'metric')).toEqual([]);
  });
});
