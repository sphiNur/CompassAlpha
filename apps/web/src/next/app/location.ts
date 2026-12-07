/**
 * The address bar as the new interface reads and writes it (P2-03).
 * wouter's browser-location primitives hear every change of the address;
 * what an address means is routes.ts, not a router's pattern strings.
 */
import { navigate, useBrowserLocation, useSearch } from 'wouter/use-browser-location';
import { isNextPath, parsePath, pathOf, type NextRoute } from './routes';

export interface Here {
  /** The screen the address names; null when it names none. */
  route: NextRoute | null;
  /** Inside the new interface, but no screen: a mistyped or outdated address. */
  unknown: boolean;
}

export function readHere(pathname: string, search: string): Here {
  const route = parsePath(pathname, search);
  return { route, unknown: route === null && isNextPath(pathname) };
}

export function useHere(): Here {
  const [pathname] = useBrowserLocation();
  const search = useSearch();
  return readHere(pathname, search);
}

/**
 * Opens a screen. `replace` puts it in place of the one on screen.
 * What follows `#` is the host's (Telegram keeps the launch's data
 * there, and reads it again on a reload) and stays as it is.
 */
export function go(route: NextRoute, opts: { replace?: boolean } = {}): void {
  const to = pathOf(route);
  if (to === window.location.pathname + window.location.search) return;
  navigate(to + window.location.hash, { replace: opts.replace ?? false });
}
