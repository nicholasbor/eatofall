// The cooking timers, shared by every screen, so timers from different recipes
// run at the same time and "Time's up" shows wherever you are in the app.

import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';

import * as logic from '../logic/timers';
import type { NewTimer, Timer } from '../logic/timers';
import { loadTimers, saveTimers } from '../storage/timerStorage';
import { useAccountState } from './AccountContext';
import { askForNotifications, cancelAlarm, notificationsAllowed, setAlarm } from './timerAlarms';

interface TimersContextValue {
  timers: Timer[];
  /** False once we know notifications are off; null while we don't know. */
  allowed: boolean | null;
  start: (timer: Omit<NewTimer, 'id'>) => void;
  pause: (id: string) => void;
  resume: (id: string) => void;
  add: (id: string, minutes: number) => void;
  /** Cancels a running timer, or says Done to one that has ended. */
  remove: (id: string) => void;
  stopRecipe: (recipeId: number) => void;
}

const TimersContext = createContext<TimersContextValue | null>(null);

export function TimersProvider({ children }: { children: ReactNode }) {
  const { userId } = useAccountState();
  const [timers, setTimers] = useState<Timer[]>([]);
  const [allowed, setAllowed] = useState<boolean | null>(null);
  // The newest timers, for two changes before the next redraw
  const latest = useRef<Timer[]>([]);
  // Saving waits for loading, so a quick start never overwrites saved timers
  const loading = useRef<Promise<void>>(Promise.resolve());

  const lastUser = useRef<string | null>(null);

  useEffect(() => {
    let current = true;
    // Signed out, or someone else signed in: the last user's alarms mustn't ring
    if (lastUser.current !== null && lastUser.current !== userId) latest.current.forEach((timer) => cancelAlarm(timer.id));
    lastUser.current = userId;
    latest.current = [];
    setTimers([]);
    if (userId === null) return;
    loading.current = loadTimers(userId)
      .catch(() => [])
      .then((saved) => {
        if (!current) return;
        latest.current = [...saved, ...latest.current];
        setTimers(latest.current);
        // Set every alarm again: Android forgets them if the app was force-stopped
        saved.forEach((timer) => {
          if (!logic.isFinished(timer, Date.now())) setAlarm(timer);
        });
      });
    return () => {
      current = false;
    };
  }, [userId]);

  // Check again on return: you may have just changed it in the phone's settings
  useEffect(() => {
    const check = () => void notificationsAllowed().then(setAllowed, () => undefined);
    check();
    const listener = AppState.addEventListener('change', (state) => {
      if (state === 'active') check();
    });
    return () => listener.remove();
  }, []);

  /** Changes the timers, saves them, and sets or cancels the alarms that changed. */
  const update = useCallback(
    (change: (timers: Timer[], now: number) => Timer[]) => {
      if (userId === null) return;
      const before = latest.current;
      const after = change(before, Date.now());
      latest.current = after;
      setTimers(after);
      void loading.current.then(() => saveTimers(userId, latest.current)).catch(() => undefined);
      after.filter((timer) => !before.includes(timer)).forEach(setAlarm);
      before.filter((old) => !after.some((timer) => timer.id === old.id)).forEach((old) => cancelAlarm(old.id));
    },
    [userId],
  );

  const value = useMemo<TimersContextValue>(
    () => ({
      timers,
      allowed,
      start: (timer) => {
        const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
        update((all, now) => logic.startTimer(all, { ...timer, id }, now));
        // The timer is already running while the phone asks
        void askForNotifications().then(setAllowed, () => undefined);
      },
      pause: (id) => update((all, now) => logic.pauseTimer(all, id, now)),
      resume: (id) => update((all, now) => logic.resumeTimer(all, id, now)),
      add: (id, minutes) => update((all, now) => logic.addTime(all, id, minutes * logic.MINUTE, now)),
      remove: (id) => update((all) => logic.removeTimer(all, id)),
      stopRecipe: (recipeId) => update((all) => logic.removeRecipeTimers(all, recipeId)),
    }),
    [timers, allowed, update],
  );
  return <TimersContext.Provider value={value}>{children}</TimersContext.Provider>;
}

export function useTimers(): TimersContextValue {
  const value = useContext(TimersContext);
  if (!value) throw new Error('useTimers needs a TimersProvider above it');
  return value;
}

/** The time now, updated twice a second while `ticking`, and as soon as you come back to the app. */
export function useNow(ticking: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!ticking) return;
    const tick = () => setNow(Date.now());
    tick();
    const interval = setInterval(tick, 500);
    const listener = AppState.addEventListener('change', (state) => {
      if (state === 'active') tick();
    });
    return () => {
      clearInterval(interval);
      listener.remove();
    };
  }, [ticking]);
  return now;
}
