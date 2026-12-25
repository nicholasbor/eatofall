// After the connection drops while meals are being planned, the backend often
// finishes anyway. This looks for the plan it saved, so the user isn't told it
// failed and doesn't plan the same day twice.

/** How long the backend can take to plan a day, counted from the request. */
export const PLANNING_TIME_MS = 120_000;
const CHECK_EVERY_MS = 5_000;
/** Checks that fail in a row before we accept that the phone is offline. */
const MAX_FAILED_CHECKS = 3;

export type SavedPlanCheck<T> =
  | { status: 'saved'; plan: T }
  /** We could look, and there is no new plan. */
  | { status: 'not_saved' }
  /** The phone is offline, so we can't tell. */
  | { status: 'unknown' };

interface Options {
  /** The plan the user already had for the day; anything else is the new one. */
  previousId: number | null;
  /** Stop looking at this time (milliseconds, like Date.now()). */
  until: number;
  /** Passed in so the tests don't have to wait. */
  now?: () => number;
  wait?: (ms: number) => Promise<void>;
}

/** Keeps asking for the day's plan until a new one turns up or time runs out. */
export async function findSavedPlan<T extends { plan_id: number }>(
  getPlan: () => Promise<T | null>,
  { previousId, until, now = Date.now, wait = (ms) => new Promise((done) => setTimeout(done, ms)) }: Options,
): Promise<SavedPlanCheck<T>> {
  let failed = 0;
  while (true) {
    try {
      const plan = await getPlan();
      failed = 0;
      if (plan && plan.plan_id !== previousId) return { status: 'saved', plan };
      if (now() >= until) return { status: 'not_saved' };
    } catch {
      failed++;
      if (failed >= MAX_FAILED_CHECKS) return { status: 'unknown' };
    }
    await wait(CHECK_EVERY_MS);
  }
}
