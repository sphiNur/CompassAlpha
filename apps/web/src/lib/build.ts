/**
 * The build this page runs: index.html's `<meta name="compass-build">`,
 * which vite.config.ts fills with VITE_BUILD_SHA (the commit a deploy
 * builds) or else the build's start time. null when the tag is missing or
 * was never filled.
 *
 * Review COREWEB2-22 (2026-11-12): the version check and the saved query
 * cache each read the tag, with different fallbacks. Review COREWEB1-12:
 * Settings → About showed a constant no build defined, so always "dev".
 */
export function runningBuildId(): string | null {
  if (typeof document === 'undefined') return null;
  const v = (document.querySelector('meta[name="compass-build"]') as HTMLMetaElement | null)
    ?.content;
  return v && v !== '%VITE_BUILD_SHA%' ? v : null;
}

/**
 * The release's name for people, `2026.12.08-1`: the day it was deployed
 * and its number that day (scripts/lib/releaseName.ts), from index.html's
 * `<meta name="compass-release">`. null in a build no deploy named.
 */
export function runningReleaseName(): string | null {
  if (typeof document === 'undefined') return null;
  const v = (document.querySelector('meta[name="compass-release"]') as HTMLMetaElement | null)
    ?.content?.trim();
  return v && v !== '%VITE_RELEASE_NAME%' ? v : null;
}

/**
 * How the client logs name this release: `2026.12.08-1 3488bfd1` (name and
 * short sha, both: the name for people, the sha for the code), the sha
 * alone in a build no deploy named. At most 32 characters, the column's.
 */
export function releaseLabel(): string {
  const sha = runningBuildId() ?? 'dev';
  const name = runningReleaseName();
  return name ? `${name} ${sha.slice(0, 8)}` : sha;
}
