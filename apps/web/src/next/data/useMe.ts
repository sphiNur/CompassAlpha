/**
 * What the Me page shows and changes (roadmap P2-05): who the person is,
 * the two languages, light or dark, the build. The languages are the
 * account's (saved on the server, the same on every phone); light or
 * dark is this phone's.
 */
import { useMemo } from 'react';
import type { Locale } from '@compass/i18n';
import { useTheme } from '@compass/ui';
import { useErrToast } from '../../hooks/useErrToast';
import { runningBuildId } from '../../lib/build';
import { roleLabeller } from '../../lib/roleLabels';
import { trpc } from '../../lib/trpc';
import { useAuthStore } from '../../stores/authStore';
import { useWords } from '../kit/words';

export type Look = 'system' | 'light' | 'dark';

type Theme = ReturnType<typeof useTheme>['theme'];
/** The app's themes by the names the page uses: `apple` is the light one. */
const THEME_OF = { system: 'native', light: 'apple', dark: 'dark' } as const satisfies Record<
  Look,
  Theme
>;
const lookOf = (theme: Theme): Look =>
  theme === 'apple' ? 'light' : theme === 'dark' ? 'dark' : 'system';

export interface Me {
  person: {
    name: string;
    avatarUrl: string | null;
    roles: string[];
    stores: string[];
    workspace: string;
  };
  locale: Locale;
  setLocale(next: Locale): void;
  /** The second language of product names; null for one language. */
  secondLocale: Locale | null;
  setSecondLocale(next: Locale | null): void;
  /** A language is being saved. */
  saving: boolean;
  look: Look;
  setLook(next: Look): void;
  build: string;
}

export function useMe(): Me | null {
  const words = useWords();
  const session = useAuthStore((s) => s.session);
  const patchSession = useAuthStore((s) => s.patchSession);
  const errToast = useErrToast();
  const { theme, setTheme } = useTheme();
  const setLocale = trpc.auth.setLocale.useMutation({
    onSuccess: (next) => patchSession(next),
    onError: errToast('common.errors.actionFailed'),
  });
  const setSecond = trpc.auth.setSecondaryLocale.useMutation({
    onSuccess: (next) => patchSession(next),
    onError: errToast('common.errors.actionFailed'),
  });
  const roles = useMemo(() => {
    const text = roleLabeller(words.t);
    return [...new Set(session?.roleSlugs ?? [])].map((slug) => text.name({ slug }));
  }, [session?.roleSlugs, words]);

  if (!session) return null;
  return {
    person: {
      name: session.user.displayName,
      avatarUrl: session.user.avatarUrl ?? null,
      roles,
      stores: session.stores.map((s) => s.name),
      workspace: session.member.orgName,
    },
    locale: session.user.locale,
    setLocale: (locale) => setLocale.mutate({ locale }),
    secondLocale: session.user.secondaryLocale ?? null,
    setSecondLocale: (secondaryLocale) => setSecond.mutate({ secondaryLocale }),
    saving: setLocale.isPending || setSecond.isPending,
    look: lookOf(theme),
    setLook: (next) => setTheme(THEME_OF[next]),
    build: runningBuildId() ?? 'dev',
  };
}
