import { describe, expect, it } from 'bun:test';
import {
  PACKED_ID_LENGTH,
  decodeStartParam,
  encodeStartParam,
  packId,
  unpackId,
  type StartTarget,
} from './startParam';

// Roadmap P2-03: a link from a notification opens one screen of the new
// interface. Telegram's start parameter takes letters, digits, _ and -.

const STORE = '3f2b8c1e-9a4d-4e7f-b6a5-0c1d2e3f4a5b';
const RUN = 'ffffffff-ffff-4fff-bfff-ffffffffffff';
const ZERO = '00000000-0000-0000-0000-000000000000';

describe('packId', () => {
  it('packs a UUID into 22 URL-safe characters and back', () => {
    for (const id of [STORE, RUN, ZERO]) {
      const packed = packId(id)!;
      expect(packed).toHaveLength(PACKED_ID_LENGTH);
      expect(packed).toMatch(/^[A-Za-z0-9_-]+$/);
      expect(unpackId(packed)).toBe(id);
    }
  });

  it('is the same whatever the case of the UUID, and gives lower case back', () => {
    expect(packId(STORE.toUpperCase())).toBe(packId(STORE));
    expect(unpackId(packId(STORE.toUpperCase())!)).toBe(STORE);
  });

  it('agrees with base64url of the bytes', () => {
    const bytes = Buffer.from(STORE.replace(/-/g, ''), 'hex');
    expect(packId(STORE)).toBe(bytes.toString('base64url'));
  });

  it('refuses what is not a UUID, and what is not a packed one', () => {
    expect(packId('store-1')).toBeNull();
    expect(packId('')).toBeNull();
    expect(unpackId('short')).toBeNull();
    expect(unpackId('!'.repeat(PACKED_ID_LENGTH))).toBeNull();
    // 22 characters whose last four bits are not zero name no 16 bytes.
    expect(unpackId('A'.repeat(21) + 'B')).toBeNull();
  });
});

describe('start parameters', () => {
  const targets: StartTarget[] = [
    { kind: 'approve', storeId: STORE },
    { kind: 'receive', storeId: STORE },
    { kind: 'dayclose', storeId: STORE },
    { kind: 'close', runId: RUN },
    { kind: 'objection', runId: RUN, storeId: STORE },
    { kind: 'daily', date: '2026-12-03' },
  ];

  it('every kind goes there and back', () => {
    for (const target of targets) {
      const param = encodeStartParam(target)!;
      expect(decodeStartParam(param)).toEqual(target);
    }
  });

  it('uses only the characters Telegram allows, and stays short', () => {
    for (const target of targets) {
      const param = encodeStartParam(target)!;
      expect(param).toMatch(/^[A-Za-z0-9_-]+$/);
      expect(param.length).toBeLessThanOrEqual(48);
    }
    expect(encodeStartParam({ kind: 'daily', date: '2026-12-03' })).toBe('ds-20261203');
  });

  it('an id that itself holds "-" or "_" is still read by position', () => {
    // RUN packs to characters that include "_" and "-".
    const param = encodeStartParam({ kind: 'objection', runId: RUN, storeId: RUN })!;
    expect(param.slice(3)).toMatch(/[-_]/);
    expect(decodeStartParam(param)).toEqual({ kind: 'objection', runId: RUN, storeId: RUN });
  });

  it('does not encode a bad id or a day that does not exist', () => {
    expect(encodeStartParam({ kind: 'approve', storeId: 'store-1' })).toBeNull();
    expect(encodeStartParam({ kind: 'objection', runId: RUN, storeId: 'x' })).toBeNull();
    expect(encodeStartParam({ kind: 'daily', date: '2026-02-30' })).toBeNull();
    expect(encodeStartParam({ kind: 'daily', date: '3 Dec' })).toBeNull();
  });

  it('reads nothing from the older kinds, an unknown kind or a damaged one', () => {
    for (const param of [
      null,
      undefined,
      '',
      'inv_abcdef',
      'tab_order',
      'zz-' + packId(STORE),
      'ap-' + packId(STORE)!.slice(1),
      'ap-' + packId(STORE) + 'x',
      'ob-' + packId(RUN),
      'ob-' + packId(RUN) + '_' + packId(STORE),
      'ds-20260230',
      'ds-2026123',
      'ap',
    ]) {
      expect(decodeStartParam(param)).toBeNull();
    }
  });

  it('ignores spaces around it', () => {
    expect(decodeStartParam(` ds-20261203 `)).toEqual({ kind: 'daily', date: '2026-12-03' });
  });
});
