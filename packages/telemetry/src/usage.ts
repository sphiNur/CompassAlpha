/**
 * Who uses which page, where a flow stalls, and what became of a write.
 *
 * The client log had errors and a few purchaser timings; it could not say
 * who opened a page and left without acting, or how long an order takes
 * to place. Four kinds of event answer that:
 *
 *   page.open    target = page, data.from = the page before
 *   page.leave   target = page, action = switch | hidden, data = { ms, taps }
 *   flow.step    target = flow, action = step,
 *                data = { ms, taps, writes, page } since the first tap on
 *                this page after it opened or after the step before
 *   write.result target = procedure, action = ok | queued | refused | failed
 *                ok is counted and sent as one line per procedure
 *                ({ n, msAvg, msMax }); the others one line each
 *                ({ ms, status })
 *
 * Page names, procedure names, counts and durations only: no amounts, no
 * product or person names, no ids.
 *
 * The tracker knows nothing of the browser: the app tells it what
 * happened and gives it the logger (`apps/web/src/lib/usage.ts`).
 */
import type { LogEvent } from './common';

export type UsageSink = (kind: string, event: Pick<LogEvent, 'action' | 'target' | 'data'>) => void;

export type WriteOutcome = 'ok' | 'queued' | 'refused' | 'failed';

/** The step a successful write completes, by procedure. */
export const FLOW_STEPS: Readonly<Record<string, readonly [flow: string, step: string]>> = {
  'order.submit': ['order', 'submitted'],
  'order.withdraw': ['order', 'withdrawn'],
  'order.approve': ['approval', 'approved'],
  'order.reject': ['approval', 'rejected'],
  'order.unapprove': ['approval', 'unapproved'],
  'run.create': ['purchase', 'created'],
  'run.startPurchase': ['purchase', 'started'],
  'run.startDelivery': ['purchase', 'delivering'],
  'run.finish': ['purchase', 'finished'],
  'run.reopen': ['purchase', 'reopened'],
  'run.deliverToStore': ['receiving', 'delivered'],
  'run.markStoreItemsOk': ['receiving', 'allOk'],
  'run.confirmStore': ['receiving', 'confirmed'],
  'settlement.save': ['dailyClose', 'saved'],
};

interface OpenPage {
  name: string;
  since: number;
  taps: number;
  /** The first tap since the page opened or since its last step. */
  spanStart: number | null;
  spanTaps: number;
  spanWrites: number;
}

interface OkWrites {
  n: number;
  msTotal: number;
  msMax: number;
}

export class UsageTracker {
  private page: OpenPage | null = null;
  private hidden = false;
  private ok = new Map<string, OkWrites>();

  constructor(
    private readonly log: UsageSink,
    private readonly now: () => number = Date.now,
  ) {}

  /** The page on screen. Naming the open page again changes nothing. */
  openPage(name: string): void {
    if (this.page?.name === name) return;
    const from = this.page?.name ?? null;
    this.leave('switch');
    this.page = this.fresh(name);
    if (!this.hidden) this.log('page.open', { target: name, data: { from } });
  }

  /**
   * The app went to the background (or is being closed): the page's time
   * ends here, and the counted writes go out with it.
   */
  hide(): void {
    if (this.hidden) return;
    this.hidden = true;
    const name = this.page?.name;
    this.leave('hidden');
    if (name) this.page = this.fresh(name);
  }

  /** Back in view: the same page opens again, and its time starts over. */
  show(): void {
    if (!this.hidden) return;
    this.hidden = false;
    if (!this.page) return;
    const name = this.page.name;
    this.page = this.fresh(name);
    this.log('page.open', { target: name, data: { from: name, resumed: true } });
  }

  tap(): void {
    const page = this.page;
    if (!page) return;
    page.taps++;
    page.spanTaps++;
    page.spanStart ??= this.now();
  }

  /** What became of one write; `ms` from sending to the answer. */
  write(procedure: string, outcome: WriteOutcome, ms: number, status?: number): void {
    const page = this.page;
    if (page) page.spanWrites++;
    if (outcome !== 'ok') {
      this.log('write.result', {
        target: procedure,
        action: outcome,
        data: { ms: Math.round(ms), ...(status === undefined ? {} : { status }) },
      });
      return;
    }
    const sum = this.ok.get(procedure) ?? { n: 0, msTotal: 0, msMax: 0 };
    sum.n++;
    sum.msTotal += ms;
    sum.msMax = Math.max(sum.msMax, ms);
    this.ok.set(procedure, sum);

    const step = FLOW_STEPS[procedure];
    if (!step) return;
    const at = this.now();
    this.log('flow.step', {
      target: step[0],
      action: step[1],
      data: {
        // No tap before it (a replayed write, a keyboard): no duration.
        ms: page?.spanStart == null ? null : at - page.spanStart,
        taps: page?.spanTaps ?? 0,
        writes: page?.spanWrites ?? 0,
        page: page?.name ?? null,
      },
    });
    if (page) {
      page.spanStart = null;
      page.spanTaps = 0;
      page.spanWrites = 0;
    }
  }

  /** One line per procedure for the writes that went through since the last call. */
  flushWrites(): void {
    for (const [procedure, sum] of this.ok) {
      this.log('write.result', {
        target: procedure,
        action: 'ok',
        data: { n: sum.n, msAvg: Math.round(sum.msTotal / sum.n), msMax: Math.round(sum.msMax) },
      });
    }
    this.ok.clear();
  }

  private fresh(name: string): OpenPage {
    return { name, since: this.now(), taps: 0, spanStart: null, spanTaps: 0, spanWrites: 0 };
  }

  private leave(action: 'switch' | 'hidden'): void {
    const page = this.page;
    if (!page) return;
    this.log('page.leave', {
      target: page.name,
      action,
      data: { ms: this.now() - page.since, taps: page.taps },
    });
    this.flushWrites();
  }
}
