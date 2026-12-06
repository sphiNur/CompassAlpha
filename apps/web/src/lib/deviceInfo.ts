/**
 * What the app runs on, logged once per page load (`app.device`) and as the
 * `platform` of every client log (owner, 2026-12-06: a freeze seen on one
 * iPhone only could not be told apart from other devices, because nothing
 * said which phone, system or Telegram each person uses).
 *
 * Telegram does not tell a Mini App its own app version: `tgVersion` is the
 * Bot API version the client supports, which moves with Telegram releases.
 * iOS does not name the phone model either; the screen size and pixel
 * ratio (402×874 @3 is an iPhone 16 Pro) narrow it down.
 */
import { getLogger } from '@compass/telemetry';
import { getTg } from './telegram';

export interface DeviceInfo {
  /** Telegram's own platform name ('ios', 'android', 'tdesktop', …); null outside Telegram. */
  tg: string | null;
  /** Bot API version the Telegram client supports. */
  tgVersion: string | null;
  /** 'iOS', 'Android', 'Windows', 'macOS', 'Linux' or null. */
  os: string | null;
  /** e.g. '18.5' or '14'; null when the browser does not say. */
  osVersion: string | null;
  /** CSS pixels and pixel ratio, e.g. '402x874@3'. */
  screen: string;
  /** Whether the browser has same-document view transitions. */
  viewTransitions: boolean;
  /** The browser's user agent, clipped. */
  ua: string;
}

/** OS and version from a user agent string. */
export function osFromUserAgent(ua: string): { os: string | null; osVersion: string | null } {
  const ios = /(?:iPhone|iPad|iPod).*? OS (\d+(?:_\d+){0,2})/.exec(ua);
  if (ios) return { os: 'iOS', osVersion: ios[1]!.replace(/_/g, '.') };
  const android = /Android (\d+(?:\.\d+){0,2})/.exec(ua);
  if (android) return { os: 'Android', osVersion: android[1]! };
  if (/Android/.test(ua)) return { os: 'Android', osVersion: null };
  const mac = /Mac OS X (\d+(?:[._]\d+){0,2})/.exec(ua);
  if (mac) return { os: 'macOS', osVersion: mac[1]!.replace(/_/g, '.') };
  const win = /Windows NT (\d+\.\d+)/.exec(ua);
  if (win) return { os: 'Windows', osVersion: win[1]! };
  if (/Linux/.test(ua)) return { os: 'Linux', osVersion: null };
  return { os: null, osVersion: null };
}

export function describeDevice(): DeviceInfo {
  const ua = typeof navigator === 'undefined' ? '' : navigator.userAgent;
  const tg = getTg();
  const { os, osVersion } = osFromUserAgent(ua);
  const w = typeof screen === 'undefined' ? 0 : screen.width;
  const h = typeof screen === 'undefined' ? 0 : screen.height;
  const dpr = typeof window === 'undefined' ? 1 : Math.round((window.devicePixelRatio || 1) * 100) / 100;
  return {
    tg: tg?.platform ?? null,
    tgVersion: (tg as { version?: string } | null)?.version ?? null,
    os,
    osVersion,
    screen: `${w}x${h}@${dpr}`,
    viewTransitions:
      typeof document !== 'undefined' && 'startViewTransition' in (document as object),
    ua: ua.slice(0, 300),
  };
}

/**
 * The short form for the `platform` column of every client log (32
 * characters): Telegram platform, OS and version, Bot API version, e.g.
 * 'ios iOS18.5 tg9.1'.
 */
export function platformTag(d: Pick<DeviceInfo, 'tg' | 'os' | 'osVersion' | 'tgVersion'>): string {
  const parts = [
    d.tg ?? 'web',
    d.os ? `${d.os}${d.osVersion ?? ''}` : null,
    d.tgVersion ? `tg${d.tgVersion}` : null,
  ];
  return parts.filter(Boolean).join(' ').slice(0, 32);
}

/**
 * Once per page load, just after start: `app.device` with the full
 * description, and the short tag on every later client log. Never throws.
 */
export function reportDevice(): void {
  try {
    const device = describeDevice();
    const logger = getLogger();
    logger.setPlatform(platformTag(device));
    logger.log('info', 'app.device', { data: { ...device } }, { quiet: true });
  } catch {
    /* logger not booted */
  }
}
