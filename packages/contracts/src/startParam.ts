/**
 * The start parameter of a link into the new interface (roadmap P2-03).
 *
 * A bot link can carry one short parameter (`?startapp=<param>`), which
 * the page reads when it opens. Telegram allows letters, digits, `_` and
 * `-` only, so a link to a screen is a two-letter kind and the ids it
 * needs, packed:
 *
 *   ap-<store>          this store's orders to review, today
 *   rc-<store>          tonight's delivery to this store
 *   cl-<run>            check and close this purchase
 *   ob-<run>-<store>    this store's objection to that purchase
 *   ds-<yyyymmdd>       the daily summary of that day
 *   dc-<store>          today's handover sheet of this store
 *
 * An id is the 16 bytes of its UUID in URL-safe base64: 22 characters,
 * so the longest parameter is 48. Those characters include `-` and `_`,
 * which is why the parts are read by position, not split.
 *
 * `inv_…` (an invitation) and `tab_<name>` (the present interface's tabs)
 * are older, use `_`, and are not read here.
 *
 * Shared by whoever writes such a link (the notifications, later) and
 * the web, which reads it. No zod: the web imports this at start.
 */

export type StartTarget =
  | { kind: 'approve'; storeId: string }
  | { kind: 'receive'; storeId: string }
  | { kind: 'close'; runId: string }
  | { kind: 'objection'; runId: string; storeId: string }
  | { kind: 'daily'; date: string }
  | { kind: 'dayclose'; storeId: string };

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Characters of a packed id. */
export const PACKED_ID_LENGTH = 22;

/** A UUID as 22 URL-safe characters; null when it is not a UUID. */
export function packId(uuid: string): string | null {
  if (!UUID_RE.test(uuid)) return null;
  const hex = uuid.replace(/-/g, '');
  const bytes: number[] = [];
  for (let i = 0; i < 32; i += 2) bytes.push(parseInt(hex.slice(i, i + 2), 16));
  let out = '';
  for (let i = 0; i < 16; i += 3) {
    const a = bytes[i]!;
    const b = bytes[i + 1];
    const c = bytes[i + 2];
    out += B64[a >> 2];
    out += B64[((a & 3) << 4) | ((b ?? 0) >> 4)];
    if (b !== undefined) out += B64[((b & 15) << 2) | ((c ?? 0) >> 6)];
    if (c !== undefined) out += B64[c & 63];
  }
  return out;
}

/** The UUID packed by packId; null for anything else. */
export function unpackId(packed: string): string | null {
  if (packed.length !== PACKED_ID_LENGTH) return null;
  const values: number[] = [];
  for (const ch of packed) {
    const v = B64.indexOf(ch);
    if (v < 0) return null;
    values.push(v);
  }
  // 22 characters hold 132 bits; a UUID is 128, so the last four are zero.
  if ((values[21]! & 15) !== 0) return null;
  let hex = '';
  let buffer = 0;
  let bits = 0;
  for (const v of values) {
    buffer = (buffer << 6) | v;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      if (hex.length < 32) hex += ((buffer >> bits) & 255).toString(16).padStart(2, '0');
      buffer &= (1 << bits) - 1;
    }
  }
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function isCalendarDate(date: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const at = new Date(Date.UTC(y, mo - 1, d));
  return at.getUTCFullYear() === y && at.getUTCMonth() === mo - 1 && at.getUTCDate() === d;
}

/** The parameter for a link to `target`; null when an id or the date is not one. */
export function encodeStartParam(target: StartTarget): string | null {
  const id = (uuid: string) => packId(uuid);
  switch (target.kind) {
    case 'approve':
      return id(target.storeId) && `ap-${id(target.storeId)}`;
    case 'receive':
      return id(target.storeId) && `rc-${id(target.storeId)}`;
    case 'dayclose':
      return id(target.storeId) && `dc-${id(target.storeId)}`;
    case 'close':
      return id(target.runId) && `cl-${id(target.runId)}`;
    case 'objection':
      return id(target.runId) && id(target.storeId)
        ? `ob-${id(target.runId)}-${id(target.storeId)}`
        : null;
    case 'daily':
      return isCalendarDate(target.date) ? `ds-${target.date.replace(/-/g, '')}` : null;
  }
}

/** What a start parameter points at; null for none, an older kind, or a damaged one. */
export function decodeStartParam(param: string | null | undefined): StartTarget | null {
  const raw = param?.trim();
  if (!raw || raw[2] !== '-') return null;
  const kind = raw.slice(0, 2);
  const rest = raw.slice(3);
  if (kind === 'ds') {
    if (!/^\d{8}$/.test(rest)) return null;
    const date = `${rest.slice(0, 4)}-${rest.slice(4, 6)}-${rest.slice(6)}`;
    return isCalendarDate(date) ? { kind: 'daily', date } : null;
  }
  if (kind === 'ob') {
    if (rest.length !== PACKED_ID_LENGTH * 2 + 1 || rest[PACKED_ID_LENGTH] !== '-') return null;
    const runId = unpackId(rest.slice(0, PACKED_ID_LENGTH));
    const storeId = unpackId(rest.slice(PACKED_ID_LENGTH + 1));
    return runId && storeId ? { kind: 'objection', runId, storeId } : null;
  }
  const id = unpackId(rest);
  if (!id) return null;
  if (kind === 'ap') return { kind: 'approve', storeId: id };
  if (kind === 'rc') return { kind: 'receive', storeId: id };
  if (kind === 'dc') return { kind: 'dayclose', storeId: id };
  if (kind === 'cl') return { kind: 'close', runId: id };
  return null;
}
