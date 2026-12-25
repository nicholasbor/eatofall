import { describe, expect, it } from '@jest/globals';

import { BAR_GAP, MIN_PART_WIDTH, sizeParts, type BarPart } from './dayBar';

const part = (slot: BarPart['slot'], kcal: number, position = 1): BarPart => ({ slot, position, kcal });
const DAY = [part('breakfast', 476), part('lunch', 634), part('dinner', 742), part('snack', 256)];

describe('sizeParts', () => {
  it('fills the bar, with more room for meals with more calories', () => {
    const sized = sizeParts(DAY, 336, 12);
    const used = sized.reduce((sum, p) => sum + p.width, 0) + BAR_GAP * 3;
    expect(used).toBeCloseTo(336, 5);
    expect(sized[2].width).toBeGreaterThan(sized[1].width);
    expect(sized.map((p) => p.label)).toEqual(['Breakfast', 'Lunch', 'Dinner', 'Snack']);
  });

  it('shortens the labels that don’t fit, and numbers more than one snack', () => {
    const day = [...DAY.slice(0, 3), part('snack', 90), part('snack', 80, 2), part('snack', 70, 3)];
    expect(sizeParts(day, 312, 16).map((p) => p.label)).toEqual(['B', 'Lunch', 'Dinner', 'S1', 'S2', 'S3']);
  });

  it('never cuts a name off: “Snack” is 36dp wide at 12sp', () => {
    for (let kcal = 50; kcal < 400; kcal += 10) {
      const snack = sizeParts([...DAY.slice(0, 3), part('snack', kcal)], 312, 12)[3];
      if (snack.label === 'Snack') expect(snack.width).toBeGreaterThan(36);
    }
  });

  it('keeps a tiny meal visible, and copes with one meal or none', () => {
    expect(sizeParts([part('dinner', 2000), part('snack', 1)], 300, 12)[1].width).toBeGreaterThanOrEqual(MIN_PART_WIDTH);
    expect(sizeParts([part('dinner', 0)], 300, 12)).toHaveLength(1);
    expect(sizeParts([], 300, 12)).toEqual([]);
    expect(sizeParts(DAY, 0, 12)).toEqual([]);
  });
});
