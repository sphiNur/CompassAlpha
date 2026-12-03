/**
 * The Approval page's first line names a store only when the queue under
 * it is that one store's. Over a queue of several stores, a single store's
 * name said the orders were all from it.
 */
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const page = readFileSync(
  fileURLToPath(new URL('../../ApprovalPage.tsx', import.meta.url)),
  'utf8',
);

describe('the store line of the Approval page', () => {
  test('is rendered for a queue of one store, and not otherwise', () => {
    expect(page).toMatch(
      /\{storeScoped \? \(\s*<div[^>]*data-testid="approval-store-line"[^>]*>\s*<PageStoreLine \/>\s*<\/div>\s*\) : null\}/,
    );
  });

  test('is the only store line on the page', () => {
    expect(page.match(/<PageStoreLine\b/g)).toHaveLength(1);
  });
});
