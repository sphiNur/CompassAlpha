import { describe, expect, test } from 'bun:test';
import { previewAsked, previewBuilt } from '../kitPreview';

// Owner, 2026-12-07: the component preview is not for production yet.
describe('which builds have the component preview', () => {
  test('the development server and a build that asked for it', () => {
    expect(previewBuilt(true, undefined)).toBe(true);
    expect(previewBuilt(false, '1')).toBe(true);
  });

  test('no other build: a production build without the switch has none', () => {
    expect(previewBuilt(false, undefined)).toBe(false);
    expect(previewBuilt(undefined, undefined)).toBe(false);
    expect(previewBuilt(false, '')).toBe(false);
    expect(previewBuilt(false, '0')).toBe(false);
    expect(previewBuilt(false, 'true')).toBe(false);
  });

  test('a build without it never opens it, whatever the address says', () => {
    expect(previewAsked(false)).toBe(false);
  });
});
