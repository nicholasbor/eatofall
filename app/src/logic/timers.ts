// Cooking timers. A running timer stores the moment it ends, not a countdown,
// so it's still right after the phone locks or the app closes. Every function
// here takes the timers and the time now, and gives back new timers.

import type { Recipe } from '../api';
import { capitalise } from './recipes';

export interface Timer {
  id: string;
  /** Kept whole, so a tap can go back to the step even after cooking has finished. */
  recipe: Recipe;
  servings: number;
  /** Counts from 0. */
  step: number;
  /** 'Salmon fillet, step 3' */
  name: string;
  /** What the step said: '12 to 15 min'. */
  label: string;
  /** When it ends, in milliseconds since 1970. Null while paused. */
  ends_at: number | null;
  /** What was left when it was paused, in milliseconds. Null while running. */
  paused_ms: number | null;
}

export const MINUTE = 60_000;
/** The longest time you can add at once. */
export const MAX_ADD_MINUTES = 600;

export type NewTimer = Pick<Timer, 'id' | 'recipe' | 'servings' | 'step' | 'label'> & {
  seconds: number;
  /** The first ingredient the step names, if any. */
  ingredient: string | null;
};

export function startTimer(timers: Timer[], { seconds, ingredient, ...timer }: NewTimer, now: number): Timer[] {
  const name = `${capitalise(ingredient ?? timer.recipe.name)}, step ${timer.step + 1}`;
  return [...timers, { ...timer, name, ends_at: now + seconds * 1000, paused_ms: null }];
}

const change = (timers: Timer[], id: string, update: (timer: Timer) => Timer) =>
  timers.map((timer) => (timer.id === id ? update(timer) : timer));

/** What is left, in milliseconds; 0 once it has ended. */
export const remaining = (timer: Timer, now: number) => timer.paused_ms ?? Math.max(0, (timer.ends_at ?? now) - now);

export const isFinished = (timer: Timer, now: number) => timer.ends_at !== null && timer.ends_at <= now;

/** A timer that has already ended can't be paused: it's waiting for you to say Done or add time. */
export const pauseTimer = (timers: Timer[], id: string, now: number) =>
  change(timers, id, (timer) =>
    timer.ends_at === null || isFinished(timer, now)
      ? timer
      : { ...timer, ends_at: null, paused_ms: timer.ends_at - now },
  );

export const resumeTimer = (timers: Timer[], id: string, now: number) =>
  change(timers, id, (timer) =>
    timer.paused_ms === null ? timer : { ...timer, ends_at: now + timer.paused_ms, paused_ms: null },
  );

/** Adds time to what is left. Once it has ended, the new time counts from now. */
export const addTime = (timers: Timer[], id: string, ms: number, now: number) =>
  change(timers, id, (timer) =>
    timer.paused_ms !== null
      ? { ...timer, paused_ms: timer.paused_ms + ms }
      : { ...timer, ends_at: Math.max(timer.ends_at ?? now, now) + ms },
  );

export const removeTimer = (timers: Timer[], id: string) => timers.filter((timer) => timer.id !== id);

export const removeRecipeTimers = (timers: Timer[], recipe_id: number) =>
  timers.filter((timer) => timer.recipe.recipe_id !== recipe_id);

/** Timers still counting or paused: running ones first, soonest first. */
export function activeTimers(timers: Timer[], now: number): Timer[] {
  return timers
    .filter((timer) => !isFinished(timer, now))
    .sort((a, b) => Number(a.paused_ms !== null) - Number(b.paused_ms !== null) || remaining(a, now) - remaining(b, now));
}

/** Timers that have ended and still need a Done, the first to end first. */
export function finishedTimers(timers: Timer[], now: number): Timer[] {
  return timers.filter((timer) => isFinished(timer, now)).sort((a, b) => a.ends_at! - b.ends_at!);
}

/** The name with 'step 3' kept on one line. */
export const nameForScreen = (timer: Timer) => timer.name.replace(/ (\d+)$/, '\u00a0$1');

/** 754_000 → '12:34'; over an hour, '1:02:34'. Rounds up, so 0:00 only shows at the end. */
export function clockText(ms: number): string {
  const total = Math.ceil(ms / 1000);
  const two = (n: number) => String(n).padStart(2, '0');
  const [hours, minutes, seconds] = [Math.floor(total / 3600), Math.floor((total % 3600) / 60), total % 60];
  return hours > 0 ? `${hours}:${two(minutes)}:${two(seconds)}` : `${minutes}:${two(seconds)}`;
}

/** How long ago it ended: null under a minute, then '5 min ago'. */
export function endedAgo(timer: Timer, now: number): string | null {
  const minutes = Math.floor((now - (timer.ends_at ?? now)) / MINUTE);
  if (minutes < 1) return null;
  return minutes < 60 ? `${minutes} min ago` : `${Math.floor(minutes / 60)} h ago`;
}

/** The minutes typed for a custom time, or null if they aren't a whole number from 1 to 600. */
export function parseMinutes(text: string): number | null {
  if (!/^\d+$/.test(text.trim())) return null;
  const minutes = Number(text);
  return minutes >= 1 && minutes <= MAX_ADD_MINUTES ? minutes : null;
}
