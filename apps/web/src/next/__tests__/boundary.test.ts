/**
 * The line between the two interfaces (roadmap P2-03, design 07 §5).
 *
 * The new interface is built beside the present one and will replace it;
 * the present one will then be deleted in one piece. That only works if
 * neither leans on the other, so the rules are checked here, on the
 * files themselves:
 *
 *   1. Nothing outside `src/next/` imports from it, except the one place
 *      that chooses between the two (app/ShellSwitch.tsx) and the one
 *      that opens its component preview (app/KitPreviewGate.tsx).
 *   2. `src/next/` imports nothing from the present interface's pages,
 *      frame or components. What it shares with it is below both: `lib/`,
 *      `hooks/`, `stores/` and the workspace packages. `next/legacy/` is
 *      the one folder allowed to wrap a present page while its
 *      replacement is not built.
 *   3. Only `next/platform/` knows about Telegram.
 *   4. A screen or a kit component does not call the API itself: it uses
 *      a hook from `next/data/`.
 *   5. No file of it is longer than 400 lines.
 *   6. Its text is in the sizes of its own scale (P2-04).
 *   7. A screen draws numbers with <Money> and <Qty> and takes its
 *      buttons from the kit (P2-04).
 */
import { describe, expect, it } from 'bun:test';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const SRC = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const rel = (file: string) => relative(SRC, file).split(sep).join('/');

function filesUnder(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) return filesUnder(full);
    return /\.(ts|tsx)$/.test(name) ? [full] : [];
  });
}

/** The code of a file without its comments (a comment may name anything). */
function code(file: string): string {
  return readFileSync(file, 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '')
    .replace(/([^:'"`])\/\/.*$/gm, '$1');
}

/** What a file imports, as paths under src/ (relative imports) or package names. */
function importsOf(file: string): string[] {
  const out: string[] = [];
  const text = code(file);
  const re = /(?:from\s+|import\s*\(\s*|import\s+)['"]([^'"]+)['"]/g;
  for (let m = re.exec(text); m; m = re.exec(text)) {
    const spec = m[1]!;
    out.push(spec.startsWith('.') ? rel(resolve(dirname(file), spec)) : spec);
  }
  return out;
}

const ALL = filesUnder(SRC);
const NEXT = ALL.filter((f) => rel(f).startsWith('next/'));
const REST = ALL.filter((f) => !rel(f).startsWith('next/'));
const isTest = (f: string) => /__tests__\/|\.test\.tsx?$/.test(rel(f));
const inside = (path: string, dir: string) => path === dir || path.startsWith(`${dir}/`);

describe('the line between the two interfaces', () => {
  it('finds the files it is about', () => {
    expect(NEXT.length).toBeGreaterThan(5);
    expect(REST.length).toBeGreaterThan(100);
    expect(importsOf(join(SRC, 'app/ShellSwitch.tsx'))).toContain('next/app/NextShell');
  });

  it('1. only app/ShellSwitch.tsx and app/KitPreviewGate.tsx reach into next/', () => {
    const reaching = REST.flatMap((f) =>
      importsOf(f)
        .filter((i) => inside(i, 'next'))
        .map((i) => `${rel(f)} → ${i}`),
    );
    expect(reaching.sort()).toEqual([
      'app/KitPreviewGate.tsx → next/preview/PreviewPage',
      'app/ShellSwitch.tsx → next/app/NextShell',
    ]);
  });

  it('2. next/ takes nothing from the present pages, frame or components', () => {
    const FORBIDDEN = ['pages', 'app', 'components'];
    const taken = NEXT.filter((f) => !rel(f).startsWith('next/legacy/')).flatMap((f) =>
      importsOf(f)
        .filter((i) => FORBIDDEN.some((dir) => inside(i, dir)))
        .map((i) => `${rel(f)} → ${i}`),
    );
    expect(taken).toEqual([]);
  });

  it('3. only next/platform/ knows about Telegram', () => {
    const knows = NEXT.filter((f) => !rel(f).startsWith('next/platform/') && !isTest(f))
      .filter((f) => /telegram/i.test(code(f)))
      .map(rel);
    expect(knows).toEqual([]);
  });

  it('4. screens and kit components reach the API through next/data/', () => {
    const direct = NEXT.filter((f) => /^next\/(screens|kit)\//.test(rel(f)) && !isTest(f))
      .filter((f) => importsOf(f).some((i) => i === 'lib/trpc' || i.startsWith('@trpc/')))
      .map(rel);
    expect(direct).toEqual([]);
  });

  it('6. text is in the sizes of the scale, and no other', () => {
    // packages/ui/tailwind.preset.js, NEXT_FONT_SIZE_SCALE. The present
    // interface's sizes (text-old-*), Tailwind's own (text-sm, text-lg)
    // and sizes written out (text-[13px]) stay out.
    const OTHER = /\btext-(?:old-[a-z0-9-]+|xs|sm|base|lg|[2-9]?xl|\[[0-9.]+(?:px|rem|em)\])/g;
    const found = NEXT.filter((f) => !isTest(f)).flatMap((f) =>
      [...code(f).matchAll(OTHER)].map((m) => `${rel(f)}: ${m[0]}`),
    );
    expect(found).toEqual([]);
  });

  it('7. a screen draws its numbers with <Money> and <Qty>, and its buttons from the kit', () => {
    const SCREENS = NEXT.filter((f) => /^next\/screens\//.test(rel(f)) && !isTest(f));
    const own = SCREENS.flatMap((f) => {
      const text = code(f);
      const hits = [];
      if (/<button\b/.test(text)) hits.push('<button>');
      if (/toLocaleString\(|Intl\.NumberFormat|\.toFixed\(/.test(text))
        hits.push('a number format');
      if (importsOf(f).some((i) => i === 'lib/format')) hits.push('lib/format');
      return hits.map((h) => `${rel(f)}: ${h}`);
    });
    expect(own).toEqual([]);
  });

  it('5. no file of next/ is longer than 400 lines', () => {
    const long = NEXT.filter((f) => !isTest(f))
      .map((f) => ({ file: rel(f), lines: readFileSync(f, 'utf8').split('\n').length }))
      .filter((f) => f.lines > 400);
    expect(long).toEqual([]);
  });
});
