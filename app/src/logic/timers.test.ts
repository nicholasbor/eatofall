import { describe, expect, it } from '@jest/globals';

import { RECIPE } from '../testing/recipe';
import {
  activeTimers,
  addTime,
  clockText,
  endedAgo,
  finishedTimers,
  MINUTE,
  parseMinutes,
  pauseTimer,
  remaining,
  removeRecipeTimers,
  removeTimer,
  resumeTimer,
  startTimer,
  type NewTimer,
  type Timer,
} from './timers';

const NOW = 1_800_000_000_000;
const start = (timers: Timer[], id: string, minutes: number, more: Partial<NewTimer> = {}, now = NOW) =>
  startTimer(
    timers,
    { id, recipe: RECIPE, servings: 1, step: 0, label: `${minutes} min`, seconds: minutes * 60, ingredient: 'salmon', ...more },
    now,
  );
const ids = (timers: Timer[]) => timers.map((timer) => timer.id);

describe('timers', () => {
  it('stores when it ends, and is named by its step', () => {
    const [timer] = start([], 'a', 12, { step: 2 });
    expect(timer).toMatchObject({ name: 'Salmon, step 3', ends_at: NOW + 12 * MINUTE, paused_ms: null });
    expect(start([], 'a', 12, { ingredient: null })[0].name).toBe('Banana porridge, step 1');
  });

  it('runs several at once, from different recipes, soonest first', () => {
    let timers = start([], 'rice', 12);
    timers = start(timers, 'salmon', 5, { recipe: { ...RECIPE, recipe_id: 8 } });
    timers = start(timers, 'egg', 7);
    expect(ids(activeTimers(timers, NOW))).toEqual(['salmon', 'egg', 'rice']);
    // Time passing ends one without touching the others
    const later = NOW + 6 * MINUTE;
    expect(ids(finishedTimers(timers, later))).toEqual(['salmon']);
    expect(ids(activeTimers(timers, later))).toEqual(['egg', 'rice']);
    expect(remaining(timers[0], later)).toBe(6 * MINUTE);
  });

  it('shows both when two end together, and keeps one when the other is done', () => {
    const timers = start(start([], 'a', 5), 'b', 5);
    const end = NOW + 5 * MINUTE;
    expect(ids(finishedTimers(timers, end - 1))).toEqual([]);
    expect(ids(finishedTimers(timers, end))).toEqual(['a', 'b']);
    expect(ids(finishedTimers(removeTimer(timers, 'a'), end))).toEqual(['b']);
    const more = addTime(timers, 'a', 3 * MINUTE, end);
    expect(ids(finishedTimers(more, end))).toEqual(['b']);
    expect(ids(activeTimers(more, end))).toEqual(['a']);
  });

  it('counts time added after the end from the tap, as often as you like', () => {
    const tap = NOW + 14 * MINUTE; // 2 minutes after a 12 minute timer ended
    let timers = addTime(start([], 'a', 12), 'a', 3 * MINUTE, tap);
    expect(timers[0].ends_at).toBe(tap + 3 * MINUTE);
    const again = tap + 4 * MINUTE;
    expect(ids(finishedTimers(timers, again))).toEqual(['a']);
    timers = addTime(timers, 'a', MINUTE, again);
    expect(timers[0].ends_at).toBe(again + MINUTE);
  });

  it('adds to what is left while running or paused', () => {
    const running = addTime(start([], 'a', 12), 'a', 3 * MINUTE, NOW + MINUTE);
    expect(remaining(running[0], NOW + MINUTE)).toBe(14 * MINUTE);
    const paused = addTime(pauseTimer(running, 'a', NOW + MINUTE), 'a', MINUTE, NOW + 99 * MINUTE);
    expect(remaining(paused[0], NOW + 99 * MINUTE)).toBe(15 * MINUTE);
  });

  it('pauses and carries on', () => {
    const paused = pauseTimer(start(start([], 'a', 5), 'b', 9), 'a', NOW + 2 * MINUTE);
    const later = NOW + 60 * MINUTE;
    expect(remaining(paused[0], later)).toBe(3 * MINUTE);
    expect(ids(activeTimers(paused, NOW + 3 * MINUTE))).toEqual(['b', 'a']); // paused ones last
    expect(ids(finishedTimers(paused, later))).toEqual(['b']);
    expect(resumeTimer(paused, 'a', later)[0].ends_at).toBe(later + 3 * MINUTE);
  });

  it('can’t pause one that has ended', () => {
    const timers = start([], 'a', 5);
    expect(pauseTimer(timers, 'a', NOW + 6 * MINUTE)).toEqual(timers);
  });

  it('is still right after a restart, because only the end time is stored', () => {
    const saved = JSON.stringify(start(start([], 'a', 5), 'b', 20));
    const restarted = JSON.parse(saved) as Timer[];
    const later = NOW + 8 * MINUTE;
    expect(ids(finishedTimers(restarted, later))).toEqual(['a']);
    expect(endedAgo(restarted[0], later)).toBe('3 min ago');
    expect(remaining(restarted[1], later)).toBe(12 * MINUTE);
  });

  it('stops one recipe’s timers and leaves the others', () => {
    const timers = start(start([], 'a', 5), 'b', 5, { recipe: { ...RECIPE, recipe_id: 8 } });
    expect(ids(removeRecipeTimers(timers, RECIPE.recipe_id))).toEqual(['b']);
  });

  it('writes the time left', () => {
    expect(clockText(12 * MINUTE)).toBe('12:00');
    expect(clockText(754_200)).toBe('12:35');
    expect(clockText(62 * MINUTE + 5000)).toBe('1:02:05');
    expect(clockText(1)).toBe('0:01');
    expect(clockText(0)).toBe('0:00');
  });

  it('reads a custom time', () => {
    expect(parseMinutes('8')).toBe(8);
    expect(['', '0', '-3', '1.5', '601', 'abc'].map(parseMinutes)).toEqual([null, null, null, null, null, null]);
  });
});
