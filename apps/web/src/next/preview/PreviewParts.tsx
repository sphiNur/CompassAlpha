/**
 * The component preview, part by part (roadmap P2-04): every component
 * of `next/kit` in each of its states, on made-up data.
 */
import { useState, type ReactNode } from 'react';
import {
  Button,
  EmptyNote,
  ErrorNote,
  Flag,
  LoadingRows,
  Money,
  OfflineNote,
  Qty,
  QtyStepper,
  Row,
  SyncChip,
  qtyText,
  useWords,
} from '../kit';
import type { Samples } from './samples';

function Part({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section data-testid={`preview-${id}`} className="border-t border-[var(--c-divider)] py-4">
      <h2 className="px-page pb-2 text-title text-[var(--c-fg)]">{title}</h2>
      {children}
    </section>
  );
}

const SCALE = ['hero', 'head', 'num', 'title', 'body', 'sub', 'min', 'bar'] as const;
const SCALE_CLASS: Record<(typeof SCALE)[number], string> = {
  hero: 'text-hero',
  head: 'text-head',
  num: 'text-num',
  title: 'text-title',
  body: 'text-body',
  sub: 'text-sub',
  min: 'text-min',
  bar: 'text-bar',
};

export function PreviewParts({ s }: { s: Samples }) {
  const words = useWords();
  const q = (value: string | number) => qtyText(words.locale, value) ?? '';
  const [kg, setKg] = useState(7.5);
  const [pieces, setPieces] = useState(2);
  const [tapped, setTapped] = useState(0);
  const [beef, eggs, rice] = [s.products[5]!, s.products[4]!, s.products[6]!];

  return (
    <>
      <Part id="type" title={s.chrome.type}>
        <div className="flex flex-col gap-2 px-page">
          {SCALE.map((name) => (
            <p key={name} className={`${SCALE_CLASS[name]} text-[var(--c-fg)]`}>
              {s.scale[name]}
            </p>
          ))}
        </div>
      </Part>

      <Part id="numbers" title={s.chrome.numbers}>
        <div className="flex flex-col gap-2 px-page">
          <div className="flex items-baseline justify-between gap-3">
            <span className="text-body text-[var(--c-fg-muted)]">{s.total}</span>
            <Money amount="12350000" unit={s.currency} size="hero" />
          </div>
          <div className="flex items-baseline justify-between gap-3">
            <span className="text-body">{beef.name}</span>
            <Money amount="96000.00" />
          </div>
          <div className="flex items-baseline justify-between gap-3">
            <span className="text-body">{eggs.name}</span>
            <Money amount="1234.5" unit={s.currency} />
          </div>
          <div className="flex items-baseline justify-between gap-3">
            <span className="text-body">{rice.name}</span>
            <Money amount={null} />
          </div>
          <div className="flex items-baseline justify-between gap-3">
            <span className="text-body">{beef.name}</span>
            <Qty value="7.700" unit={beef.unit} />
          </div>
          <div className="flex items-baseline justify-between gap-3">
            <span className="text-body">{rice.name}</span>
            <Qty value="1200.25" unit={rice.unit} />
          </div>
        </div>
      </Part>

      <Part id="rows" title={s.chrome.rows}>
        <Row
          title={eggs.name}
          detail={`${eggs.unit} · ${s.lastLabel(q(eggs.last), eggs.unit)}`}
          end={<Money amount={eggs.price} />}
        />
        <Row
          title={beef.name}
          secondTitle={beef.second}
          detail={s.lastLabel(q(beef.last), beef.unit)}
          flags={
            <>
              <Flag tone="warn">{s.more(q(2.3), beef.unit)}</Flag>
              <Flag tone="warn">{s.priceChanged}</Flag>
            </>
          }
          end={<Qty value="10.3" unit={beef.unit} />}
        />
        <Row
          testId="preview-row-tap"
          title={rice.name}
          secondTitle={rice.second}
          flags={<Flag tone="danger">{s.notBought}</Flag>}
          end={<Qty value={0} unit={rice.unit} />}
          onClick={() => setTapped((n) => n + 1)}
        />
        <p data-testid="preview-row-taps" className="px-page text-min text-[var(--c-fg-muted)]">
          {tapped}
        </p>
      </Part>

      <Part id="stepper" title={s.chrome.stepper}>
        <Row
          title={beef.name}
          detail={s.lastLabel(q(beef.last), beef.unit)}
          end={
            <QtyStepper label={beef.name} value={kg} step={0.5} unit={beef.unit} onChange={setKg} />
          }
        />
        <Row
          title={eggs.name}
          detail={s.lastLabel(q(eggs.last), eggs.unit)}
          end={
            <QtyStepper
              label={eggs.name}
              value={pieces}
              step={1}
              max={5}
              unit={eggs.unit}
              onChange={setPieces}
            />
          }
        />
        <Row
          title={rice.name}
          end={
            <QtyStepper
              label={rice.name}
              value={0}
              step={0.5}
              unit={rice.unit}
              disabled
              onChange={() => {}}
            />
          }
        />
      </Part>

      <Part id="flags" title={s.chrome.flags}>
        <div className="flex flex-wrap gap-2 px-page">
          <Flag tone="warn">{s.more(q(2.3), 'kg')}</Flag>
          <Flag tone="warn">{s.priceChanged}</Flag>
          <Flag tone="danger">{s.short(q(1), eggs.unit)}</Flag>
          <Flag tone="danger">{s.notBought}</Flag>
        </div>
        <div className="flex flex-wrap gap-4 px-page pt-4">
          <Flag tone="warn" onClick={() => setTapped((n) => n + 1)}>
            {s.more(q(2.3), 'kg')}
          </Flag>
          <Flag tone="danger" onClick={() => setTapped((n) => n + 1)}>
            {s.notBought}
          </Flag>
        </div>
      </Part>

      <Part id="unsynced" title={s.chrome.unsynced}>
        <div className="flex flex-wrap items-center gap-4 px-page">
          <SyncChip waiting={3} held={0} onClick={() => {}} />
          <SyncChip waiting={1} held={2} onClick={() => {}} />
        </div>
        <div className="flex flex-col items-start gap-1 px-page pt-2">
          <SyncChip withWords waiting={3} held={0} onClick={() => {}} />
          <SyncChip withWords waiting={1} held={2} onClick={() => {}} />
        </div>
      </Part>

      <Part id="buttons" title={s.chrome.buttons}>
        <div className="flex flex-col gap-3 px-page">
          <Button size="action" block>
            {s.submit(12)}
          </Button>
          <div className="flex gap-3">
            <Button variant="secondary">{s.saveDraft}</Button>
            <Button loading>{s.submit(3)}</Button>
          </div>
          <Button size="action" block disabled disabledHint={s.cannotWhy}>
            {s.cannot}
          </Button>
        </div>
      </Part>

      <Part id="states" title={s.chrome.states}>
        <h3 className="px-page pb-1 text-sub text-[var(--c-fg-muted)]">{s.chrome.loading}</h3>
        <LoadingRows rows={3} onRetry={() => {}} />
        <h3 className="px-page pb-1 pt-4 text-sub text-[var(--c-fg-muted)]">{s.chrome.empty}</h3>
        <EmptyNote
          title={s.emptyTitle}
          body={s.emptyBody}
          action={<Button variant="secondary">{s.emptyAction}</Button>}
        />
        <h3 className="px-page pb-1 pt-4 text-sub text-[var(--c-fg-muted)]">{s.chrome.offline}</h3>
        <OfflineNote time="21:40" />
        <Row
          title={beef.name}
          detail={s.lastLabel(q(beef.last), beef.unit)}
          end={<Qty value="7.5" unit={beef.unit} />}
        />
        <h3 className="px-page pb-1 pt-4 text-sub text-[var(--c-fg-muted)]">{s.chrome.failed}</h3>
        <ErrorNote code="E-4F2A" onRetry={() => {}} />
      </Part>
    </>
  );
}
