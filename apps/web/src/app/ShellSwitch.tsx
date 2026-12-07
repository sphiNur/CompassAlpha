/**
 * Draws one of the two interfaces (roadmap P2-02, 2026-12): the present
 * one (Shell) or the one being built beside it (src/next/, loaded only
 * for the people who are shown it). Which one, and when a change is
 * drawn, is lib/shellChoice.ts.
 *
 * The present interface is also the net under the new one: if the new
 * one cannot be loaded (no connection, a deploy in between) or fails
 * while drawing, this start goes on in the present one. Nobody is left
 * without a way to order, buy or receive because of the switch.
 */
import {
  Component,
  Suspense,
  lazy,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ErrorInfo,
  type ReactNode,
} from 'react';
import type { UiVariant } from '@compass/contracts/uiVariant';
import { LoadingState } from '@compass/ui';
import { useAuthStore } from '../stores/authStore';
import {
  flipTiming,
  isClassicThisStart,
  leaveNextAddress,
  subscribeClassicThisStart,
  takeShellChangeIsMine,
  wantedVariant,
} from '../lib/shellChoice';
import { Shell } from './Shell';

const NextShell = lazy(() =>
  import('../next/app/NextShell').then(
    (m) => ({ default: m.NextShell }),
    (err: unknown) => {
      reportFallback(err, 'load');
      leaveNextAddress();
      return { default: Shell };
    },
  ),
);

/** The new interface gave way to the present one: say so in the client log. */
function reportFallback(err: unknown, where: string): void {
  void import('@compass/telemetry').then((m) => {
    try {
      const error = err instanceof Error ? err : new Error(String(err));
      m.getLogger().error(error, `next-shell:${where}`);
    } catch {
      /* logger not booted */
    }
  });
}

/** The interface on screen: what is wanted, once it may be drawn. */
function useShownVariant(): UiVariant {
  const session = useAuthStore((s) => s.session);
  const currentStoreId = useAuthStore((s) => s.currentStoreId);
  const classicThisStart = useSyncExternalStore(subscribeClassicThisStart, isClassicThisStart);
  const wanted = classicThisStart ? 'classic' : wantedVariant(session, currentStoreId);
  const [shown, setShown] = useState(wanted);
  const startedAt = useRef(Date.now());
  const seen = useRef({ session, currentStoreId, changes: 0 });

  useEffect(() => {
    const before = seen.current;
    const storePicked = before.currentStoreId !== currentStoreId;
    const changes = before.changes + (before.session !== session ? 1 : 0);
    seen.current = { session, currentStoreId, changes };
    if (wanted === shown) return;
    const timing = flipTiming({
      byThePerson: takeShellChangeIsMine() || storePicked,
      hidden: document.visibilityState === 'hidden',
      sinceStartMs: Date.now() - startedAt.current,
      sessionChanges: changes,
    });
    if (timing === 'now') {
      setShown(wanted);
      return;
    }
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') setShown(wanted);
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [wanted, shown, session, currentStoreId]);

  return shown;
}

class NextShellBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    reportFallback(error, 'draw');
    console.error('[NextShellBoundary]', error, info);
  }

  override render(): ReactNode {
    if (!this.state.failed) return this.props.children;
    leaveNextAddress();
    return <Shell />;
  }
}

export function ShellSwitch() {
  const shown = useShownVariant();
  if (shown !== 'next') {
    // Before Shell reads the address (P2-03).
    leaveNextAddress();
    return <Shell />;
  }
  return (
    <NextShellBoundary>
      <Suspense fallback={<LoadingState className="h-full" />}>
        <NextShell />
      </Suspense>
    </NextShellBoundary>
  );
}
