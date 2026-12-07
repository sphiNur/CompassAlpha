/**
 * The night's steps in the present interface (roadmap P2-06). Things are
 * found the way a person finds them, by role and name, as in
 * `tests/main-flow.spec.ts`; the bar is walked by `data-testid`.
 *
 * It has no list of what waits for a person (its badges count rows of
 * data, per tab), so `expectWaiting` passes here.
 */
import { expect, type Locator, type Page } from '@playwright/test';
import { openTab } from '../tests/nav';
import type { Desk } from './night';
import type { World } from './world';

const main = (page: Page): Locator => page.getByRole('main');
const mainButton = (page: Page): Locator => page.getByTestId('page-main-button');
const sheet = (page: Page): Locator => page.getByRole('dialog');
/** The store the page works in: on the page's first line. */
const storeLine = (page: Page): Locator =>
  page.getByTestId('shell-header').locator('[data-testid="page-store-line"]:visible').first();
/** The innermost list item that names a product. */
const item = (page: Page, product: string): Locator =>
  main(page)
    .locator('li:not([data-testid="approval-original"] li)')
    .filter({ hasText: product })
    .last();

export function classicDesk(world: World): Desk {
  const store = world.store.name;
  return {
    async open({ page }) {
      await page.goto('/');
      await expect(page.getByTestId('shell-header')).toBeVisible();
    },

    async expectWaiting() {},

    async order({ page }, lines) {
      await openTab(page, 'order');
      await expect(storeLine(page)).toContainText(store);
      for (const line of lines) {
        // Taps are gathered into one write; wait for it to land, or the
        // page's main button is still disabled when it is tapped.
        const saved = page.waitForResponse((res) => res.url().includes('order.adjustItem'));
        for (let i = 0; i < line.taps; i++) {
          await item(page, line.product).getByRole('button', { name: 'Increase' }).click();
        }
        await saved;
        await expect(
          item(page, line.product).getByRole('button', { name: /^Quantity/ }),
        ).toHaveAccessibleName(`Quantity ${line.shows} — tap for quick amounts`);
      }
      await expect(mainButton(page)).toHaveAccessibleName(`Submit order (${lines.length})`);
      await mainButton(page).click();
      await expect(main(page).getByRole('status')).toContainText('Submitted · awaiting review');
    },

    async approve({ page }) {
      await openTab(page, 'approve');
      await expect(main(page)).toContainText(store);
      await main(page).getByRole('button', { name: 'Approve', exact: true }).click();
      await expect(
        main(page).getByRole('heading', { name: 'No orders waiting for review' }),
      ).toBeVisible();
    },

    async startBuying({ page }, products) {
      await openTab(page, 'run');
      await expect(main(page).getByRole('heading', { name: 'Ready to plan' })).toBeVisible();
      await mainButton(page).click();
      await expect(main(page)).toContainText(`0 bought · 0 n/a · ${products} left`);
    },

    async buy({ page }, { product, price, method }) {
      const row = item(page, product);
      await main(page)
        .getByRole('button', { name: new RegExp(`^Enter price ${product}`) })
        .click();
      await row.getByRole('textbox', { name: 'unit price' }).fill(price);
      await expect(row.getByTestId('price-in-full')).toContainText(`${price},000 UZS`);
      if (method === 'Transfer') {
        await row.getByRole('button', { name: 'Payment method: Cash' }).click();
      }
      await row.getByRole('button', { name: `Save purchase: ${product}` }).click();
      await expect(
        row.getByRole('button', { name: new RegExp(`^Bought ${product}`) }),
      ).toBeVisible();
      await expect(row.getByRole('button', { name: `Payment method: ${method}` })).toBeVisible();
    },

    async deliver({ page }) {
      await openTab(page, 'run');
      await expect(mainButton(page)).toHaveAccessibleName('Start delivery');
      await mainButton(page).click();
      await main(page)
        .getByRole('button', { name: `Mark delivered to ${store}` })
        .click();
      await expect(
        main(page).getByRole('button', { name: new RegExp(`${store}.*Awaiting confirm`) }),
      ).toBeVisible();
    },

    async receive({ page }, products) {
      await openTab(page, 'confirm');
      await expect(storeLine(page)).toContainText(store);
      await expect(main(page)).toContainText(new RegExp(`Checked\\s*0/${products}`));
      await expect(mainButton(page)).toHaveAccessibleName('All OK · Confirm receipt');
      await mainButton(page).click();
      await expect(sheet(page).getByTestId('confirm-final-summary')).toHaveText(`OK: ${products}`);
      await sheet(page).getByRole('button', { name: 'Confirm receipt' }).click();
      await expect(mainButton(page)).toBeHidden();
    },

    async finish({ page }, total) {
      await openTab(page, 'run');
      await expect(main(page)).toContainText(/Stores\s*1\/1 confirmed/);
      await mainButton(page).click();
      await expect(sheet(page).getByTestId('run-confirm-summary')).toContainText(`${total} UZS`);
      await sheet(page).getByRole('button', { name: 'Finish run' }).click();
      await expect(
        main(page).getByRole('heading', { name: 'No approved orders yet' }),
      ).toBeVisible();
    },

    async closeDay({ page }, close) {
      await openTab(page, 'settlement');
      await expect(storeLine(page)).toContainText(store);
      await page.getByRole('textbox', { name: 'Invoiced cash revenue' }).fill(close.cash);
      await page.getByRole('textbox', { name: 'Online / transfer revenue' }).fill(close.online);
      await expect(mainButton(page)).toHaveAccessibleName('Save daily close');
      await mainButton(page).click();
      await expect(main(page).getByRole('status').first()).toContainText('Daily close saved');
    },
  };
}
