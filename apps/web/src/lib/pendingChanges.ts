/**
 * Walkthrough F28 (2026-11-05): "2 项修改等待联网发送" after tapping + twice
 * on one product. The outbox holds one write per tap, but the person
 * changed one thing. Writes aimed at the same target (procedure + product
 * / session / store / run / expense) count once; a write with none of
 * those counts on its own.
 */
const TARGET_KEYS = ['skuId', 'sessionId', 'storeId', 'runId', 'expenseId'] as const;

export function pendingChangeCount(
  entries: readonly { clientSeq: number; procedure: string; input: unknown }[],
): number {
  return changeCount(entries);
}

/**
 * P2-08 (2026-12): the same count, apart for the changes still on their
 * way (`waiting`) and those that could not be sent and are no longer
 * tried on their own (`held`). A target with both counts as held.
 */
export function pendingChangeCounts(
  entries: readonly { clientSeq: number; procedure: string; input: unknown; held?: boolean }[],
): { waiting: number; held: number } {
  const total = changeCount(entries);
  const held = changeCount(entries.filter((e) => e.held));
  return { waiting: total - held, held };
}

/**
 * 2026-12: "N changes waiting to send" read the same after one second
 * and after an evening. A page whose requests had stopped getting through
 * went on taking entries, and the person behind it had no reason to
 * doubt that they were arriving. From this long on, the page says how
 * long the oldest change has waited.
 */
export const UNSENT_FOR_LONG_MS = 5 * 60_000;

/**
 * How long the oldest change still on its way has waited, in whole
 * minutes below an hour and whole hours from there, once that is long.
 * Held changes are not on their way: they have their own line.
 */
export function longWait(
  entries: readonly { enqueuedAt: number; held?: boolean }[],
  now: number,
): { unit: 'minutes' | 'hours'; value: number } | null {
  let oldest: number | null = null;
  for (const e of entries) {
    if (!e.held && (oldest === null || e.enqueuedAt < oldest)) oldest = e.enqueuedAt;
  }
  if (oldest === null) return null;
  const waited = now - oldest;
  if (waited < UNSENT_FOR_LONG_MS) return null;
  const minutes = Math.floor(waited / 60_000);
  return minutes < 60
    ? { unit: 'minutes', value: minutes }
    : { unit: 'hours', value: Math.floor(minutes / 60) };
}

function changeCount(
  entries: readonly { clientSeq: number; procedure: string; input: unknown }[],
): number {
  const keys = new Set<string>();
  for (const e of entries) {
    const input = (e.input && typeof e.input === 'object' ? e.input : {}) as Record<string, unknown>;
    const parts = TARGET_KEYS.map((k) => (typeof input[k] === 'string' ? (input[k] as string) : ''));
    keys.add(parts.some(Boolean) ? `${e.procedure}|${parts.join('|')}` : `#${e.clientSeq}`);
  }
  return keys.size;
}
