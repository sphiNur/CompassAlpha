/**
 * The words the new interface's components use (roadmap P2-04).
 *
 * `useWords` is the account's language, as everywhere else. `WordsIn`
 * sets another one for what it wraps: the component preview draws every
 * component in each language, whoever is looking.
 */
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { createI18n, ensureCatalog, isLoaded, type Locale } from '@compass/i18n';
import { useI18n } from '../../hooks/useI18n';

export type Words = ReturnType<typeof createI18n>;

const Forced = createContext<Words | null>(null);

export function WordsIn({ locale, children }: { locale: Locale; children: ReactNode }) {
  const [loaded, setLoaded] = useState(() => isLoaded(locale));
  useEffect(() => {
    let live = true;
    setLoaded(isLoaded(locale));
    void ensureCatalog(locale).then(() => {
      if (live) setLoaded(true);
    });
    return () => {
      live = false;
    };
  }, [locale]);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `loaded`: a new object once the catalog is in
  const words = useMemo(() => createI18n(locale), [locale, loaded]);
  return <Forced.Provider value={words}>{loaded ? children : null}</Forced.Provider>;
}

export function useWords(): Words {
  const forced = useContext(Forced);
  const own = useI18n();
  return forced ?? own;
}
