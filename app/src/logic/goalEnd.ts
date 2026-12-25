// What to offer when a fat-loss goal is over: the goal weight has been reached,
// or its date has passed. Either way the calculator blocks the old goal, so
// Today offers to hold the current weight instead of only saying it's blocked.

import { dailyTarget, type Profile } from './profile';
import type { IsoDate } from './target';

export interface GoalEnd {
  reason: 'reached' | 'date_passed';
  /** The same profile with the goal changed to Maintenance, ready to save. */
  maintenance: Profile;
  /** The daily target it would give. */
  maintenance_kcal: number;
}

/** Null while the goal is still running, or when something else is wrong with it. */
export function goalEnd(profile: Profile, today: IsoDate): GoalEnd | null {
  const current = dailyTarget(profile, today);
  if (current.ok || profile.goal.type !== 'lose_fat') return null;

  const codes = current.errors.map((e) => e.code);
  const reason = codes.includes('GOAL_WEIGHT_NOT_BELOW_CURRENT')
    ? 'reached'
    : codes.includes('GOAL_DATE_NOT_IN_FUTURE')
      ? 'date_passed'
      : null;
  if (reason === null) return null;

  // The user's own macros were set for losing fat, so they go back to the suggested split
  const maintenance: Profile = { ...profile, goal: { type: 'maintenance' }, custom_macros: null };
  const target = dailyTarget(maintenance, today);
  return target.ok ? { reason, maintenance, maintenance_kcal: target.target_kcal } : null;
}
