import { describe, expect, test } from 'bun:test';
import {
  canEditSent,
  editSentEndedByReview,
  isLockedStatus,
  otherRejectedBatch,
} from '../batchStatus';

// Review ORD-10 (2026-11, step 2): what the order page's hooks and views
// ask of a batch's status, said once.
describe('isLockedStatus', () => {
  test('a sent batch is no longer its owner to edit', () => {
    for (const status of ['submitted', 'approved', 'in_run', 'archived']) {
      expect(isLockedStatus(status)).toBe(true);
    }
  });

  test('a draft and a rejected batch are edited in place; no batch is not locked', () => {
    for (const status of ['draft', 'rejected', null, undefined]) {
      expect(isLockedStatus(status)).toBe(false);
    }
  });
});

describe('otherRejectedBatch', () => {
  const batches = [
    { id: 'a', status: 'approved' },
    { id: 'b', status: 'rejected' },
    { id: 'c', status: 'draft' },
  ];

  test('a rejected batch other than the one shown', () => {
    expect(otherRejectedBatch(batches, 'c')?.id).toBe('b');
    expect(otherRejectedBatch(batches, undefined)?.id).toBe('b');
  });

  test('not the batch on screen itself', () => {
    expect(otherRejectedBatch(batches, 'b')).toBeNull();
  });

  test('none rejected, or nothing loaded yet', () => {
    expect(otherRejectedBatch([{ id: 'a', status: 'submitted' }], 'x')).toBeNull();
    expect(otherRejectedBatch(undefined, 'x')).toBeNull();
  });
});

describe('canEditSent', () => {
  const sent = {
    id: 's1',
    status: 'submitted',
    initiatedByMemberId: 'me',
    claimedByMemberId: null,
  };

  test('my sent order that no one has started reviewing', () => {
    expect(canEditSent(sent, 'me')).toBe(true);
  });

  test('not once another reviewer has picked it up', () => {
    expect(canEditSent({ ...sent, claimedByMemberId: 'boss' }, 'me')).toBe(false);
  });

  test('still mine to change when I am the one reviewing it', () => {
    expect(canEditSent({ ...sent, claimedByMemberId: 'me' }, 'me')).toBe(true);
  });

  test('not someone else’s order', () => {
    expect(canEditSent({ ...sent, initiatedByMemberId: 'other' }, 'me')).toBe(false);
  });

  test('only while it waits for review', () => {
    for (const status of ['draft', 'rejected', 'approved', 'in_run', 'archived']) {
      expect(canEditSent({ ...sent, status }, 'me')).toBe(false);
    }
  });

  test('not an order the server has not answered for yet, or none', () => {
    expect(canEditSent({ ...sent, id: 'optimistic' }, 'me')).toBe(false);
    expect(canEditSent(null, 'me')).toBe(false);
    expect(canEditSent(sent, undefined)).toBe(false);
  });
});

describe('editSentEndedByReview', () => {
  const sent = { id: 's1', status: 'submitted', claimedByMemberId: null };

  test('a reviewer picked the order up', () => {
    expect(editSentEndedByReview({ ...sent, claimedByMemberId: 'boss' }, 's1', 'me')).toBe(true);
  });

  test('the order was decided or went into a run', () => {
    for (const status of ['approved', 'rejected', 'in_run', 'archived']) {
      expect(editSentEndedByReview({ ...sent, status }, 's1', 'me')).toBe(true);
    }
  });

  test('not when the page shows another order now', () => {
    expect(editSentEndedByReview({ id: 'd2', status: 'draft' }, 's1', 'me')).toBe(false);
    expect(editSentEndedByReview(null, 's1', 'me')).toBe(false);
  });

  test('not when this order is a draft again, or still mine to change', () => {
    expect(editSentEndedByReview({ ...sent, status: 'draft' }, 's1', 'me')).toBe(false);
    expect(editSentEndedByReview(sent, 's1', 'me')).toBe(false);
    expect(editSentEndedByReview({ ...sent, claimedByMemberId: 'me' }, 's1', 'me')).toBe(false);
  });
});
