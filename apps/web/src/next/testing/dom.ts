/**
 * Puts up a DOM (happy-dom) for the page tests of the new interface
 * (roadmap P2-03). Loaded before anything else by `pnpm test:pages`
 * (scripts/page-tests.ts), which runs every `*.page.tsx` under
 * `src/next/` in a run of its own, each file with fresh modules.
 *
 * Why a run of their own: the unit tests share one set of loaded modules
 * and have no DOM. A component library that looked for `document` when
 * it was first loaded keeps that answer, so a sheet loaded by a unit
 * test never opens in a page test that runs after it, and a module first
 * loaded with a DOM behaves differently in the unit tests after it.
 */
import { GlobalRegistrator } from '@happy-dom/global-registrator';

GlobalRegistrator.register({ url: 'http://localhost/n/' });
// React warns about updates outside act() unless told a test is running.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
