import { describe, expect, it } from '@jest/globals';

import { findSavedPlan } from './savedPlan';

/** Runs findSavedPlan with a pretend clock. Each answer is a plan id, null (no plan) or 'offline'. */
async function check(answers: (number | null | 'offline')[], until = 60_000) {
  let clock = 0;
  let calls = 0;
  const result = await findSavedPlan(
    async () => {
      const answer = answers[Math.min(calls++, answers.length - 1)];
      if (answer === 'offline') throw new Error('offline');
      return answer === null ? null : { plan_id: answer };
    },
    {
      previousId: 1,
      until,
      now: () => clock,
      wait: async (ms) => {
        clock += ms;
      },
    },
  );
  return { result, calls, clock };
}

describe('findSavedPlan', () => {
  it('finds a plan that was already saved, straight away', async () => {
    expect(await check([2])).toEqual({ result: { status: 'saved', plan: { plan_id: 2 } }, calls: 1, clock: 0 });
  });

  it('waits for a plan that is still being written', async () => {
    expect((await check([1, 'offline', null, 2])).result).toEqual({ status: 'saved', plan: { plan_id: 2 } });
  });

  it('doesn’t mistake the old plan for a new one, and stops when time is up', async () => {
    const { result, clock } = await check([1]);
    expect(result).toEqual({ status: 'not_saved' });
    expect(clock).toBe(60_000);
  });

  it('looks once even when the time is already up', async () => {
    expect(await check([null], 0)).toEqual({ result: { status: 'not_saved' }, calls: 1, clock: 0 });
  });

  it('gives up quickly when the phone is offline', async () => {
    const { result, calls } = await check(['offline']);
    expect(result).toEqual({ status: 'unknown' });
    expect(calls).toBe(3);
  });
});
