import { describe, expect, it } from '@jest/globals';

import { MAX_REMEMBERED, NOT_STARTED, readyText, toggleHave, untickedText, withCooking, type CookingRecord } from './cooking';

describe('cooking', () => {
  it('ticks and unticks an ingredient', () => {
    const ticked = toggleHave(NOT_STARTED, 5);
    expect(ticked.have).toEqual([5]);
    expect(toggleHave(ticked, 5).have).toEqual([]);
    expect(NOT_STARTED.have).toEqual([]);
  });

  it('remembers each recipe on its own, and can forget one', () => {
    let all = withCooking({}, 1, toggleHave(NOT_STARTED, 5), 100);
    all = withCooking(all, 2, toggleHave(NOT_STARTED, 6), 200);
    expect(all[1]).toMatchObject({ have: [5], changed_at: 100 });
    expect(Object.keys(withCooking(all, 1, null, 300))).toEqual(['2']);
  });

  it('drops the oldest when there are too many', () => {
    let all: CookingRecord = {};
    for (let id = 0; id <= MAX_REMEMBERED; id++) all = withCooking(all, id, NOT_STARTED, id);
    expect(Object.keys(all)).toHaveLength(MAX_REMEMBERED);
    expect(all[0]).toBeUndefined();
  });

  it('says how many are ready', () => {
    expect(readyText(4, 6)).toBe('4 of 6 ready');
    expect(readyText(6, 6)).toBe('All 6 ready');
    expect(untickedText(4, 6)).toBe('2 ingredients aren’t ticked yet.');
    expect(untickedText(5, 6)).toBe('1 ingredient isn’t ticked yet.');
    expect(untickedText(6, 6)).toBeNull();
  });
});
