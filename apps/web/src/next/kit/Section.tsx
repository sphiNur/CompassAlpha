/**
 * A part of a screen with its heading (roadmap P2-05): the Me page is
 * made of these.
 */
import type { ReactNode } from 'react';

export function Section(props: { title: ReactNode; children: ReactNode; testId?: string }) {
  return (
    <section data-testid={props.testId} className="pt-5">
      <h2 className="px-page pb-1 text-title text-[var(--c-fg)]">{props.title}</h2>
      {props.children}
    </section>
  );
}
