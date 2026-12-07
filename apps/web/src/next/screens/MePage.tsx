/**
 * Me (roadmap P2-05): who is signed in, the languages, light or dark,
 * what this phone has not sent yet, and the way back to the present
 * interface while the new one is being tried. The same for every role,
 * and one tap from the bottom bar or the picture on the first line: the
 * present interface keeps these behind Telegram's own menu.
 */
import { LANGUAGE_NATIVE_NAMES, type Locale } from '@compass/i18n';
import { Avatar, IconChevronRight } from '@compass/ui';
import type { Look, Me } from '../data/useMe';
import type { Unsynced } from '../data/useUnsynced';
import { Button, Choices, Row, Section, SyncChip, useWords } from '../kit';

const LANGUAGES: readonly Locale[] = ['uz', 'ru', 'en', 'zh'];
const LOOKS: readonly Look[] = ['system', 'light', 'dark'];
/** "No second language", as a value of the picker. */
const OFF = 'off';

export interface MePageProps {
  me: Me;
  unsynced: Unsynced;
  onOpenUnsynced(): void;
  onLeave(): void;
  leaving: boolean;
}

export function MePage({ me, unsynced, onOpenUnsynced, onLeave, leaving }: MePageProps) {
  const words = useWords();
  const { person } = me;
  const notSent = unsynced.waiting + unsynced.held;
  return (
    <div data-testid="next-me" className="pb-8">
      <div className="flex items-center gap-3 px-page pt-4">
        <Avatar name={person.name} src={person.avatarUrl} size={48} />
        <div className="min-w-0">
          <p data-testid="next-me-name" className="truncate text-head text-[var(--c-fg)]">
            {person.name}
          </p>
          <p className="text-sub text-[var(--c-fg-muted)]">
            {[...person.roles, person.workspace].filter(Boolean).join(' · ')}
          </p>
          {person.stores.length > 0 ? (
            <p data-testid="next-me-stores" className="text-sub text-[var(--c-fg-muted)]">
              {words.t('next.me.stores')}: {person.stores.join(', ')}
            </p>
          ) : null}
        </div>
      </div>

      <Section title={words.t('next.me.notSent')} testId="next-me-unsynced">
        {notSent === 0 ? (
          <p className="px-page py-2 text-body text-[var(--c-fg-muted)]">
            {words.t('next.me.notSent.none')}
          </p>
        ) : (
          <Row
            testId="next-me-open-unsynced"
            title={words.t('next.me.notSent.open')}
            start={
              <SyncChip
                withWords
                waiting={unsynced.waiting}
                held={unsynced.held}
                onClick={onOpenUnsynced}
                className="-ms-2"
              />
            }
            end={<IconChevronRight size={18} className="text-[var(--c-fg-muted)]" />}
            onClick={onOpenUnsynced}
          />
        )}
      </Section>

      <Section title={words.t('settings.language.title')}>
        <Choices
          testId="next-me-language"
          label={words.t('settings.language.title')}
          value={me.locale}
          disabled={me.saving}
          onChange={me.setLocale}
          options={LANGUAGES.map((code) => ({
            value: code,
            label: LANGUAGE_NATIVE_NAMES[code],
            lang: code,
          }))}
        />
      </Section>

      <Section title={words.t('settings.secondaryLanguage.title')}>
        <p className="px-page pb-1 text-sub text-[var(--c-fg-muted)]">
          {words.t('settings.secondaryLanguage.hint')}
        </p>
        <Choices
          testId="next-me-second-language"
          label={words.t('settings.secondaryLanguage.title')}
          value={me.secondLocale ?? OFF}
          disabled={me.saving}
          onChange={(next) => me.setSecondLocale(next === OFF ? null : (next as Locale))}
          options={[
            { value: OFF, label: words.t('settings.secondaryLanguage.off') },
            ...LANGUAGES.filter((code) => code !== me.locale).map((code) => ({
              value: code as string,
              label: LANGUAGE_NATIVE_NAMES[code],
              lang: code,
            })),
          ]}
        />
      </Section>

      <Section title={words.t('next.me.look')}>
        <Choices
          testId="next-me-look"
          label={words.t('next.me.look')}
          value={me.look}
          onChange={me.setLook}
          options={LOOKS.map((look) => ({ value: look, label: words.t(`next.me.look.${look}`) }))}
        />
      </Section>

      <Section title={words.t('next.me.version')}>
        <p className="px-page pb-3 text-body text-[var(--c-fg-muted)]">
          {words.t('next.me.version.body')}
        </p>
        <div className="px-page">
          <Button
            variant="secondary"
            data-testid="next-back-to-classic"
            loading={leaving}
            onClick={onLeave}
          >
            {words.t('next.backToClassic')}
          </Button>
        </div>
      </Section>

      <Section title={words.t('next.me.about')}>
        <p data-testid="next-me-build" className="px-page py-2 text-sub text-[var(--c-fg-muted)]">
          {words.t('settings.about.build')}: <span className="font-mono">{me.build}</span>
        </p>
      </Section>
    </div>
  );
}
