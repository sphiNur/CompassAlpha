/**
 * The first line of every page: the section's page switch where there is
 * one (GroupSwitch), and at its end the button that opens Settings.
 *
 * 2026-12: Settings (the language, the store, signing out, and a page's
 * own actions such as "Cancel run") opened only from Telegram's ⋯ menu,
 * or in a browser from the More page; the app's own button went with the
 * top bar on 2026-11-15. Most people never found the menu, and a role
 * with one page has no More. The button is back, on the page itself, on
 * every page. Telegram's menu entry still opens the same sheet.
 *
 * In the page's flow, not fixed: it scrolls away with the top of the
 * page, and a page's sticky bar takes the top as before.
 */
import type { ReactNode } from 'react';
import { IconGear } from '@compass/ui';
import { useI18n } from '../../hooks/useI18n';

export function ShellHeader({
  children,
  onOpenSettings,
}: {
  /** The section's page switch; nothing for a page that stands alone. */
  children?: ReactNode;
  onOpenSettings: () => void;
}) {
  const i18n = useI18n();
  return (
    <div data-testid="shell-header" className="flex items-center gap-2 px-4 pt-3">
      <div className="min-w-0 flex-1">{children}</div>
      <button
        type="button"
        data-testid="open-settings"
        aria-label={i18n.t('settings.title')}
        aria-haspopup="dialog"
        onClick={onOpenSettings}
        className="press hit-44 -me-1.5 flex h-9 w-9 flex-none items-center justify-center rounded-full text-[var(--c-fg-muted)] active:bg-[var(--c-surface-2)]"
      >
        <IconGear size={22} />
      </button>
    </div>
  );
}
