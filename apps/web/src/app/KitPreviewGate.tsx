/**
 * Draws the component preview of the new interface in place of the app
 * when this start asks for it (roadmap P2-04; lib/kitPreview.ts says
 * when). The preview needs no sign-in and calls no API, so what this
 * wraps (the session, the queries, the app itself) is not started at
 * all; it is, once the preview is closed.
 *
 * The preview is a chunk of its own, loaded only here.
 */
import { Suspense, lazy, useState, type ReactNode } from 'react';
import { previewAsked } from '../lib/kitPreview';

const KitPreview = lazy(() =>
  import('../next/preview/PreviewPage').then((m) => ({ default: m.PreviewPage })),
);

export function KitPreviewGate({ children }: { children: ReactNode }) {
  const [asked, setAsked] = useState(() => previewAsked());
  if (!asked) return <>{children}</>;
  return (
    <Suspense fallback={null}>
      <KitPreview onClose={() => setAsked(false)} />
    </Suspense>
  );
}
