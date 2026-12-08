/**
 * The name a release goes by: the day it was deployed and its number
 * that day, `2026.12.08-1`. People read it in Settings, the client logs
 * carry it, and the deploy tags the commit `v<name>` on GitHub. The
 * commit's sha stays the build's id (the version check and the smokes
 * compare that); the name is only for people.
 *
 * The day is Tashkent's, where the app is used and deployed from.
 */
export const RELEASE_TIME_ZONE = 'Asia/Tashkent';

/** `YYYY.MM.DD` of `now` in RELEASE_TIME_ZONE. */
export function releaseDay(now: Date): string {
  // en-CA writes the date as YYYY-MM-DD.
  const iso = new Intl.DateTimeFormat('en-CA', {
    timeZone: RELEASE_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
  return iso.replaceAll('-', '.');
}

const NAME = /^(\d{4}\.\d{2}\.\d{2})-(\d+)$/;

/** True for a name of this form. */
export function isReleaseName(name: string): boolean {
  return NAME.test(name);
}

/**
 * The name of the release deployed on `day`: one past the highest number
 * that day among `taken` (the live release's name and the `v…` tags on
 * GitHub, so a deploy after a rollback does not reuse a name), else 1.
 * Names of other days, and anything that is not a name, are ignored.
 */
export function nextReleaseName(
  day: string,
  taken: ReadonlyArray<string | null | undefined>,
): string {
  let highest = 0;
  for (const t of taken) {
    const m = t ? NAME.exec(t.trim().replace(/^v/, '')) : null;
    if (m && m[1] === day) highest = Math.max(highest, Number(m[2]));
  }
  return `${day}-${highest + 1}`;
}
