import { afterEach, describe, expect, test } from 'bun:test';
import { releaseLabel, runningBuildId, runningReleaseName } from '../build';

const g = globalThis as { document?: unknown };
const before = g.document;

/** A document whose two meta tags hold `build` and `release`. */
function page(build: string, release: string): void {
  g.document = {
    querySelector: (sel: string) =>
      sel.includes('compass-build')
        ? { content: build }
        : sel.includes('compass-release')
          ? { content: release }
          : null,
  };
}

afterEach(() => {
  g.document = before;
});

describe('the running release', () => {
  test('a deployed build has a name and a sha', () => {
    page('3488bfd1a2b3', '2026.12.08-1');
    expect(runningBuildId()).toBe('3488bfd1a2b3');
    expect(runningReleaseName()).toBe('2026.12.08-1');
    expect(releaseLabel()).toBe('2026.12.08-1 3488bfd1');
    expect(releaseLabel().length).toBeLessThanOrEqual(32);
  });

  test('a build no deploy named has the sha alone', () => {
    page('3488bfd1a2b3', '');
    expect(runningReleaseName()).toBeNull();
    expect(releaseLabel()).toBe('3488bfd1a2b3');
  });

  test('an unfilled tag is no name', () => {
    page('%VITE_BUILD_SHA%', '%VITE_RELEASE_NAME%');
    expect(runningBuildId()).toBeNull();
    expect(runningReleaseName()).toBeNull();
    expect(releaseLabel()).toBe('dev');
  });
});
