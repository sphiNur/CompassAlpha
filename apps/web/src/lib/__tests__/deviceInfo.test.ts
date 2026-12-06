import { describe, expect, test } from 'bun:test';
import { osFromUserAgent, platformTag } from '../deviceInfo';

describe('osFromUserAgent', () => {
  test('reads iOS, Android, macOS and Windows versions', () => {
    expect(
      osFromUserAgent(
        'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148',
      ),
    ).toEqual({ os: 'iOS', osVersion: '18.5' });
    expect(osFromUserAgent('Mozilla/5.0 (Linux; Android 14; K) AppleWebKit/537.36')).toEqual({
      os: 'Android',
      osVersion: '14',
    });
    expect(osFromUserAgent('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)')).toEqual({
      os: 'macOS',
      osVersion: '10.15.7',
    });
    expect(osFromUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64)')).toEqual({
      os: 'Windows',
      osVersion: '10.0',
    });
    expect(osFromUserAgent('')).toEqual({ os: null, osVersion: null });
  });
});

describe('platformTag', () => {
  test('fits the 32-character column', () => {
    expect(platformTag({ tg: 'ios', os: 'iOS', osVersion: '18.5', tgVersion: '9.1' })).toBe(
      'ios iOS18.5 tg9.1',
    );
    expect(platformTag({ tg: null, os: null, osVersion: null, tgVersion: null })).toBe('web');
    expect(
      platformTag({ tg: 'x'.repeat(40), os: 'iOS', osVersion: '1', tgVersion: '1' }).length,
    ).toBe(32);
  });
});
