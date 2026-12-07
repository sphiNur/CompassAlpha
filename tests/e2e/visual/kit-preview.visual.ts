/**
 * The component preview of the new interface, as it looks (roadmap
 * P2-04): at 360 and 390 px wide, light and dark, in Chinese, Uzbek and
 * Russian; all the components, and one whole screen. And the tap area of
 * every control on it: 44 px at least, both ways.
 *
 * A baseline changes only on purpose: `pnpm test:visual --update`, and
 * the new pictures are reviewed in the pull request like code.
 */
import { expect, test, type Page } from '@playwright/test';
import { measureTapTargets } from '../tutorial/tapMeasure';

const LANGS = ['zh', 'uz', 'ru'] as const;
const THEMES = ['light', 'dark'] as const;
const WIDTHS = [360, 390] as const;
const HEIGHT = 780;
/** The day on the first line of the sample screen. */
const DAY = '2026-12-03';
const MIN_TAP = 44;

async function open(
  page: Page,
  at: { lang: string; theme: string; view: 'parts' | 'screen'; width: number },
): Promise<void> {
  // Nothing but the page itself: Telegram's script is answered empty,
  // anything else outside is refused.
  await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, (route) =>
    route.request().url().includes('telegram-web-app.js')
      ? route.fulfill({ contentType: 'text/javascript', body: '' })
      : route.abort(),
  );
  await page.setViewportSize({ width: at.width, height: HEIGHT });
  await page.goto(
    `/n/preview?lang=${at.lang}&theme=${at.theme}&sizes=a&view=${at.view}&day=${DAY}`,
  );
  await page.locator('[data-testid="kit-preview"]').waitFor();
  await page.evaluate(() => document.fonts.ready);
  if (at.view === 'parts') {
    // The whole list of components in one picture: the page as tall as
    // its content.
    const tall = await page.locator('#main-content').evaluate((el) => el.scrollHeight);
    await page.setViewportSize({ width: at.width, height: tall });
  }
}

for (const view of ['parts', 'screen'] as const) {
  for (const lang of LANGS) {
    for (const theme of THEMES) {
      for (const width of WIDTHS) {
        test(`${view}: ${lang}, ${theme}, ${width} wide`, async ({ page }) => {
          await open(page, { lang, theme, view, width });
          // Loading has not yet said "slow": that is another picture.
          await expect(page.locator('[data-testid="state-slow"]')).toHaveCount(0);
          const sideways = await page.evaluate(
            () => document.documentElement.scrollWidth > window.innerWidth,
          );
          expect(sideways, 'nothing is wider than the screen').toBe(false);
          await expect(page).toHaveScreenshot(`${view}-${lang}-${theme}-${width}.png`);
        });
      }
    }
  }
}

for (const view of ['parts', 'screen'] as const) {
  for (const lang of LANGS) {
    test(`tap areas, ${view}: ${lang}, 360 wide`, async ({ page }) => {
      await open(page, { lang, theme: 'light', view, width: 360 });
      const targets = await page.evaluate(measureTapTargets, 'page' as const);
      expect(targets.length).toBeGreaterThan(view === 'parts' ? 25 : 30);
      const small = targets
        .filter((t) => !t.inline && (t.tap.w < MIN_TAP - 0.5 || t.tap.h < MIN_TAP - 0.5))
        .map((t) => `${t.testId ?? t.tag} "${t.label}": ${t.tap.w}×${t.tap.h} (${t.how})`);
      expect(small).toEqual([]);
    });
  }
}
