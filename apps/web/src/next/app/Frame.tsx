/**
 * The frame of the new interface (P2-03): the first line, the screen,
 * the bottom bar. It draws what it is given and reports taps; which
 * screen, which store and which bar are NextShell's to work out, so the
 * frame can be drawn in a test with nothing behind it.
 */
import { useEffect, useRef, type ReactNode } from 'react';
import type { BarItem, BarKey } from './access';
import { BottomBar } from './BottomBar';
import { Header, type HeaderProps } from './Header';
import type { NextRoute } from './routes';
import type { Badges } from './todos';

export interface FrameProps extends HeaderProps {
  /** Changes when the screen does: the page scrolls back to its top. */
  screenKey: string;
  bar: readonly BarItem[];
  activeBar: BarKey | null;
  /** The numbers on the bar (P2-05). */
  badges?: Badges;
  /** A line under the first one: no connection, and from when the data is. */
  notice?: ReactNode;
  onGo(route: NextRoute): void;
  children: ReactNode;
}

export function Frame(props: FrameProps) {
  const { screenKey, bar, activeBar, badges, notice, onGo, children, ...header } = props;
  const main = useRef<HTMLElement>(null);
  const first = useRef(true);
  // A new screen starts at its top, and is where a screen reader goes on.
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    main.current?.scrollTo?.({ top: 0 });
    main.current?.focus({ preventScroll: true });
  }, [screenKey]);

  return (
    <div
      data-testid="next-shell"
      className="flex h-full flex-col bg-[var(--c-bg)] text-[var(--c-fg)]"
    >
      <Header {...header} />
      {notice}
      <main
        ref={main}
        id="main-content"
        data-testid="next-main"
        data-screen={screenKey}
        tabIndex={-1}
        data-focus-fallback=""
        className="min-h-0 flex-1 overflow-y-auto outline-none"
        style={{
          WebkitOverflowScrolling: 'touch',
          overscrollBehaviorY: 'contain',
          paddingLeft: 'var(--app-safe-left, 0px)',
          paddingRight: 'var(--app-safe-right, 0px)',
        }}
      >
        {children}
      </main>
      {bar.length > 1 ? (
        <BottomBar items={bar} active={activeBar} badges={badges} onGo={onGo} />
      ) : null}
    </div>
  );
}
