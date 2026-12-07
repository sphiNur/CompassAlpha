/**
 * One night of the business, told twice: once with everyone in the
 * present interface, once with everyone in the new one (roadmap P2-06).
 * The script is `story/night.ts`; each telling has an organisation of its
 * own, and at the end the two nights must have left the same in the
 * database.
 *
 * Unlike `main-flow.spec.ts` (one administrator plays every role, and
 * checks many details of the present pages along the way), each step
 * here is done by the person whose job it is.
 */
import { expect, test } from '@playwright/test';
import { classicDesk } from '../story/classicDesk';
import { nextDesk } from '../story/nextDesk';
import { NIGHT_LEFT, tellTheNight } from '../story/night';
import { makeWorld, whatTheNightLeft, type Ui } from '../story/world';

test.describe.configure({ mode: 'serial' });

const left: Partial<Record<Ui, unknown>> = {};

for (const [seq, ui, called] of [
  [1, 'classic', 'present'],
  [2, 'next', 'new'],
] as const) {
  test(`one night, everyone in the ${called} interface`, async ({ browser }) => {
    test.setTimeout(300_000);
    const world = await makeWorld(`night-${ui}`, ui, seq);
    const desk = ui === 'classic' ? classicDesk(world) : nextDesk(world);
    const problems = await tellTheNight(world, desk, browser);
    left[ui] = await whatTheNightLeft(world);
    expect(left[ui]).toEqual(NIGHT_LEFT);
    expect(problems).toEqual([]);
  });
}

test('the two nights left the same in the database', () => {
  expect(left.classic).toBeDefined();
  expect(left.next).toEqual(left.classic);
});
