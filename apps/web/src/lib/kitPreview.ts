/**
 * Whether this start is the component preview of the new interface
 * (roadmap P2-04; the page is next/preview/PreviewPage.tsx).
 *
 * It is asked for by its address, or inside Telegram by a link whose
 * start parameter is `kit`. Telegram hands the same parameter to every
 * reload of a launch, so leaving the preview is remembered for the
 * launch.
 *
 * Owner, 2026-12-07: the preview is not for production yet; everyone
 * there sees the present interface and nothing else. A build has it only
 * when it is made with VITE_ENABLE_KIT_PREVIEW=1 (the screenshot tests
 * are), or is the development server. In any other build its address and
 * its start parameter open the app, as any unknown ones do.
 */
import { getTg } from './telegram';

export const PREVIEW_PATH = '/n/preview';
export const PREVIEW_START_PARAM = 'kit';
const LEFT_KEY = 'compass:kit-preview-left';

/** Whether this build has the preview at all. */
export function previewBuilt(dev: boolean | undefined, asked: string | undefined): boolean {
  return dev === true || asked === '1';
}

export function previewAsked(
  built: boolean = previewBuilt(import.meta.env.DEV, import.meta.env.VITE_ENABLE_KIT_PREVIEW),
): boolean {
  if (!built) return false;
  if (typeof window === 'undefined') return false;
  if (window.location.pathname === PREVIEW_PATH) return true;
  if (getTg()?.initDataUnsafe?.start_param !== PREVIEW_START_PARAM) return false;
  try {
    return window.sessionStorage.getItem(LEFT_KEY) !== '1';
  } catch {
    return true;
  }
}

/** The person closed the preview: the app itself is next. */
export function dismissPreview(): void {
  try {
    window.sessionStorage.setItem(LEFT_KEY, '1');
  } catch {
    /* it opens again on a reload */
  }
  if (window.location.pathname === PREVIEW_PATH) {
    window.history.replaceState(window.history.state, '', `/${window.location.hash}`);
  }
}
