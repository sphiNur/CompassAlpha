/**
 * The component preview (roadmap P2-04): every component of the new
 * interface in each state, and one whole screen, to look at on a real
 * phone before the screens are built. Its switches set the language,
 * light or dark, and two sets of text sizes side by side: the proposed
 * one and one step smaller (the owner's decision 5).
 *
 * It needs no sign-in and calls no API: all it shows is made up. It
 * opens at `/n/preview`, or inside Telegram from a link whose start
 * parameter is `kit` (lib/kitPreview.ts).
 *
 * The address carries the switches (`?lang=uz&theme=dark&sizes=b&view=screen`),
 * so a screenshot test opens each combination directly.
 */
import { useEffect, useState } from 'react';
import type { Locale } from '@compass/i18n';
import { Segmented, setDecimalLocale } from '@compass/ui';
import { dismissPreview } from '../../lib/kitPreview';
import { Button, WordsIn } from '../kit';
import { PreviewParts } from './PreviewParts';
import { PreviewScreen } from './PreviewScreen';
import { SAMPLES } from './samples';

const LOCALES: Locale[] = ['zh', 'uz', 'ru', 'en'];
const LOCALE_NAMES: Record<Locale, string> = {
  zh: '中文',
  uz: 'Oʻzbek',
  ru: 'Русский',
  en: 'English',
};
type Theme = 'light' | 'dark';
type Sizes = 'a' | 'b';
type View = 'parts' | 'screen';

/** One step smaller for every size of the scale, inside the preview only. */
const SMALLER = `
[data-next-sizes='b'] .text-hero { font-size: 1.25rem; }
[data-next-sizes='b'] .text-head { font-size: 1.125rem; }
[data-next-sizes='b'] .text-num { font-size: 1.0625rem; }
[data-next-sizes='b'] .text-title { font-size: 1rem; }
[data-next-sizes='b'] .text-body { font-size: 0.9375rem; }
[data-next-sizes='b'] .text-sub { font-size: 0.8125rem; }
[data-next-sizes='b'] .text-min { font-size: 0.75rem; }
[data-next-sizes='b'] .text-bar { font-size: 0.6875rem; }
`;

function pick<T extends string>(value: string | null, allowed: readonly T[], otherwise: T): T {
  return allowed.includes(value as T) ? (value as T) : otherwise;
}

function startState() {
  const query = new URLSearchParams(window.location.search);
  const lang = (document.documentElement.lang || 'en').slice(0, 2);
  const dark = document.documentElement.dataset.colorScheme === 'dark';
  return {
    locale: pick(query.get('lang'), LOCALES, pick(lang, LOCALES, 'en')),
    theme: pick<Theme>(query.get('theme'), ['light', 'dark'], dark ? 'dark' : 'light'),
    sizes: pick<Sizes>(query.get('sizes'), ['a', 'b'], 'a'),
    view: pick<View>(query.get('view'), ['parts', 'screen'], 'parts'),
    /** A fixed day for the first line, where a test asks for one. */
    day: query.get('day'),
  };
}

function today(): string {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
}

export function PreviewPage({ onClose }: { onClose(): void }) {
  const [start] = useState(startState);
  const [locale, setLocale] = useState(start.locale);
  const [theme, setTheme] = useState(start.theme);
  const [sizes, setSizes] = useState(start.sizes);
  const [view, setView] = useState(start.view);
  const s = SAMPLES[locale];

  // Light or dark, and how the fields read a decimal, for as long as the
  // preview is open.
  useEffect(() => {
    const root = document.documentElement;
    const before = root.dataset.colorScheme;
    root.dataset.colorScheme = theme;
    return () => {
      if (before) root.dataset.colorScheme = before;
    };
  }, [theme]);
  useEffect(() => {
    setDecimalLocale(locale);
    return () => setDecimalLocale(null);
  }, [locale]);
  // The address says what is on screen, so it can be sent or reloaded.
  useEffect(() => {
    if (window.location.pathname !== '/n/preview') return;
    const query = new URLSearchParams({ lang: locale, theme, sizes, view });
    if (start.day) query.set('day', start.day);
    window.history.replaceState(
      window.history.state,
      '',
      `/n/preview?${query}${window.location.hash}`,
    );
  }, [locale, theme, sizes, view, start.day]);

  const switches = (
    <div data-testid="preview-switches" className="flex flex-col gap-3 px-page py-3">
      <Segmented
        ariaLabel={s.chrome.language}
        value={locale}
        onChange={setLocale}
        options={LOCALES.map((l) => ({ value: l, label: LOCALE_NAMES[l] }))}
      />
      <Segmented
        ariaLabel={s.chrome.theme}
        value={theme}
        onChange={setTheme}
        options={[
          { value: 'light', label: s.chrome.light },
          { value: 'dark', label: s.chrome.dark },
        ]}
      />
      <Segmented
        ariaLabel={s.chrome.sizes}
        value={sizes}
        onChange={setSizes}
        options={[
          { value: 'a', label: s.chrome.sizesA },
          { value: 'b', label: s.chrome.sizesB },
        ]}
      />
      <Segmented
        ariaLabel={s.chrome.view}
        value={view}
        onChange={setView}
        options={[
          { value: 'parts', label: s.chrome.parts },
          { value: 'screen', label: s.chrome.screen },
        ]}
      />
    </div>
  );

  return (
    <WordsIn locale={locale}>
      <style>{SMALLER}</style>
      <div
        lang={locale}
        data-testid="kit-preview"
        data-next-sizes={sizes}
        data-view={view}
        className="flex h-full flex-col bg-[var(--c-bg)] text-[var(--c-fg)]"
      >
        {view === 'screen' ? (
          <>
            <div className="min-h-0 flex-1">
              <PreviewScreen key={locale} s={s} day={start.day ?? today()} />
            </div>
            <details className="flex-none border-t border-[var(--c-divider)]">
              <summary
                data-testid="preview-open-switches"
                className="flex min-h-tap items-center px-page text-sub text-[var(--c-fg-muted)]"
              >
                {s.chrome.title}
              </summary>
              {switches}
            </details>
          </>
        ) : (
          <main
            id="main-content"
            className="min-h-0 flex-1 overflow-y-auto"
            style={{ paddingTop: 'var(--app-chrome-reserve, var(--app-safe-top, 0px))' }}
          >
            <div className="flex items-start justify-between gap-3 px-page pt-4">
              <div className="min-w-0">
                <h1 className="text-head text-[var(--c-fg)]">{s.chrome.title}</h1>
                <p className="pt-1 text-sub text-[var(--c-fg-muted)]">{s.chrome.intro}</p>
              </div>
              <Button
                variant="secondary"
                className="flex-none whitespace-nowrap"
                data-testid="preview-close"
                onClick={() => {
                  dismissPreview();
                  onClose();
                }}
              >
                {s.chrome.close}
              </Button>
            </div>
            {switches}
            <PreviewParts key={locale} s={s} />
          </main>
        )}
      </div>
    </WordsIn>
  );
}
