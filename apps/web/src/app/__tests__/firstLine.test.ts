/**
 * The page's first line: the section's page switch, the store and the day
 * the page works on, and the Settings button, on one line.
 *
 * Three files have to agree for that: the shell's header has the box, the
 * store line looks the box up and draws itself into it, and the stylesheet
 * lays the box out (in the stylesheet so that the rules are not part of
 * the startup script). A page that wrapped the store line in a strip of
 * its own would leave that strip on the page as an empty band.
 */
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const read = (path: string): string =>
  readFileSync(fileURLToPath(new URL(`../../${path}`, import.meta.url)), 'utf8');

const header = read('app/shell/ShellHeader.tsx');
const storeLine = read('components/PageStoreLine.tsx');
const styles = read('styles/index.css');

/** The body of one CSS rule, by its selector. */
function rule(selector: string): string {
  const at = styles.indexOf(`${selector} {`);
  if (at < 0) return '';
  return styles.slice(at, styles.indexOf('}', at));
}

describe("the page's first line", () => {
  test('the header has the box, before the Settings button', () => {
    const box = header.indexOf('className="app-lead"');
    const button = header.indexOf('data-testid="open-settings"');
    expect(box).toBeGreaterThan(-1);
    expect(button).toBeGreaterThan(box);
  });

  test('the store line draws itself into the box of the page on screen', () => {
    expect(storeLine).toContain("const FIRST_LINE = '#main-content .app-lead';");
    expect(storeLine).toContain('createPortal(children, place)');
  });

  test('the box wraps: a store line that does not fit takes the next line', () => {
    expect(rule('.app-lead')).toContain('flex-wrap: wrap');
    // The Settings button stays on the first of the two lines.
    expect(rule('.app-head')).toContain('align-items: flex-start');
  });

  test('the switch gives way down to its words on one line each, not further', () => {
    expect(rule(".app-lead > [data-testid='group-switch']")).toContain('width: min-content');
    expect(rule(".app-lead > [data-testid='group-switch'] > [role='radiogroup']")).toContain(
      'grid-auto-columns: minmax(max-content, 1fr)',
    );
  });

  test('no page keeps a strip of its own around the store line', () => {
    const pages = [
      'pages/OrderPage.tsx',
      'pages/ConfirmPage.tsx',
      'pages/ApprovalPage.tsx',
      'pages/SettlementPage.tsx',
      'pages/order/BatchReceipt.tsx',
      'components/NoStoreYet.tsx',
    ];
    for (const path of pages) {
      const source = read(path);
      expect(source).toContain('<PageStoreLine');
      // Directly inside a sticky strip, or as the only child of a box.
      expect(source).not.toMatch(/<StickyPageBar[^>]*>\s*(\{\/\*[^]*?\*\/\}\s*)?<PageStoreLine/);
      expect(source).not.toMatch(/<div[^>]*>\s*<PageStoreLine[^>]*\/>\s*<\/div>/);
    }
  });
});
