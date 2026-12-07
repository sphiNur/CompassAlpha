/**
 * The new interface (roadmap P2-03): who is signed in, the address and
 * the device's memory, put together into the frame and the screen in it.
 *
 * Loaded only for the people who are shown it (app/ShellSwitch.tsx),
 * never with the app's start. The screens themselves come with phases 3
 * and 4; until one is built its place says so and offers the way back
 * to the present interface.
 *
 * No screen change is animated: nothing here waits on a view transition.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { businessDate } from '@compass/contracts/businessDate';
import { decodeStartParam } from '@compass/contracts/startParam';
import { LoadingState, useToast } from '@compass/ui';
import { useI18n } from '../../hooks/useI18n';
import { ALL_STORES, useAuthStore, type AuthSession } from '../../stores/authStore';
import { useLeaveNext } from '../data/useLeaveNext';
import { useMe } from '../data/useMe';
import { useToday } from '../data/useToday';
import { useUnsentChanges } from '../data/useUnsentChanges';
import { useUnsynced } from '../data/useUnsynced';
import { OfflineNote } from '../kit';
import { getPlatform, usePlatformInsets } from '../platform';
import { MePage } from '../screens/MePage';
import { MeSyncPage } from '../screens/MeSyncPage';
import { MorePage } from '../screens/MorePage';
import { Placeholder } from '../screens/Placeholder';
import { TodayPage } from '../screens/TodayPage';
import {
  barFor,
  barKeyOf,
  canOpen,
  firstScreen,
  litBarKey,
  moreFor,
  upFrom,
  type Who,
} from './access';
import { BAR_LOOK } from './BottomBar';
import { Frame } from './Frame';
import { clockText, headerDate } from './headerDate';
import {
  landing,
  markStartParamOpened,
  readLastScreen,
  saveLastScreen,
  unopenedStartParam,
} from './landing';
import { go, readHere, useHere } from './location';
import { parsePath, pathOf, routeOfStart, storeOf, withStore, type NextRoute } from './routes';
import { badgesFor } from './todos';

type Store = AuthSession['stores'][number];

/** A store's business day now; the organisation's zone where it has none of its own. */
function dayOf(store: Store | undefined, orgZone: string | undefined, now: Date): string {
  const zone = store?.timeZone ?? orgZone;
  try {
    if (zone) return businessDate(now, zone, store?.dayStartsAt);
  } catch {
    /* a zone this device does not know: its own calendar */
  }
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 10);
}

/** The time, read again each minute and when the page comes back. */
function useNow(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const tick = () => setNow(new Date());
    const timer = setInterval(tick, 60_000);
    document.addEventListener('visibilitychange', tick);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', tick);
    };
  }, []);
  return now;
}

export function NextShell() {
  const session = useAuthStore((s) => s.session);
  // AuthGate draws nothing below it without a session.
  return session ? <SignedIn session={session} /> : null;
}

function SignedIn({ session }: { session: AuthSession }) {
  const i18n = useI18n();
  const toast = useToast();
  const platform = getPlatform();
  usePlatformInsets();
  const currentStoreId = useAuthStore((s) => s.currentStoreId);
  const setCurrentStore = useAuthStore((s) => s.setCurrentStore);
  const unsynced = useUnsynced();
  const today = useToday();
  const now = useNow();
  const here = useHere();

  const who: Who = useMemo(
    () => ({
      permissions: session.permissions,
      storePermissions: session.storePermissions,
      stores: session.stores,
    }),
    [session],
  );
  const owner = `${session.user.id}:${session.member.orgId}`;
  const orgZone = session.member.timezone;
  const stores = session.stores;

  /** The store the person works in when the screen names none. */
  const homeStoreId =
    currentStoreId !== ALL_STORES && stores.some((s) => s.id === currentStoreId)
      ? (currentStoreId as string)
      : (stores[0]?.id ?? null);

  // Where to open, worked out once per start.
  const [landed, setLanded] = useState(false);
  const say = useRef({ toast, i18n });
  say.current = { toast, i18n };
  useEffect(() => {
    const param = unopenedStartParam(platform.startParam());
    const target = decodeStartParam(param);
    const today = (storeId: string) =>
      dayOf(
        stores.find((s) => s.id === storeId),
        orgZone,
        new Date(),
      );
    const at = readHere(window.location.pathname, window.location.search);
    const saved = readLastScreen();
    const lastRoute = saved ? parsePath(...splitPath(saved.path)) : null;
    const to = landing({
      start: target ? routeOfStart(target, today) : null,
      here: at.route,
      hereIsUnknown: at.unknown,
      last: saved && lastRoute ? { route: lastRoute, at: saved.at, owner: saved.owner } : null,
      owner,
      now: Date.now(),
      first: firstScreen(who, homeStoreId),
      canOpen: (route) => canOpen(who, route),
    });
    if (param) markStartParamOpened(param);
    go(to.route, { replace: true });
    if (to.refused) say.current.toast.info(say.current.i18n.t('next.refused'));
    setLanded(true);
    // Once per start: what the session or the address become later is
    // handled below, screen by screen.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const route: NextRoute | null =
    landed && here.route && here.route.name !== 'home' && canOpen(who, here.route)
      ? here.route
      : null;

  // An address that names no screen, or one this person may not open
  // (a link followed later, a role taken away meanwhile): their first.
  useEffect(() => {
    if (!landed || route) return;
    const refused = here.unknown || (here.route !== null && here.route.name !== 'home');
    go(firstScreen(who, homeStoreId), { replace: true });
    if (refused) say.current.toast.info(say.current.i18n.t('next.refused'));
  }, [landed, route, here.unknown, here.route, who, homeStoreId]);

  // The store of the screen is the store the person is working in.
  const routeStoreId = route ? storeOf(route) : null;
  useEffect(() => {
    if (routeStoreId && routeStoreId !== currentStoreId) setCurrentStore(routeStoreId);
  }, [routeStoreId, currentStoreId, setCurrentStore]);

  // Remembered for the next start: the screen, and when it was left.
  const path = route ? pathOf(route) : null;
  useEffect(() => {
    if (!path) return;
    const remember = () => saveLastScreen({ path, at: Date.now(), owner });
    remember();
    document.addEventListener('visibilitychange', remember);
    window.addEventListener('pagehide', remember);
    return () => {
      document.removeEventListener('visibilitychange', remember);
      window.removeEventListener('pagehide', remember);
    };
  }, [path, owner]);

  // Back: one step up; from a screen outside the bar, the first screen.
  const storeId = routeStoreId ?? homeStoreId;
  const bar = useMemo(() => barFor(who, storeId), [who, storeId]);
  const badges = useMemo(() => badgesFor(bar, today.todos), [bar, today.todos]);
  const up = useMemo(() => (route ? upFrom(who, storeId, route) : null), [route, who, storeId]);
  const upPath = up ? pathOf(up) : null;
  useEffect(() => {
    if (!up || !platform.hostBack) return;
    return platform.onBack(() => go(up, { replace: true }));
    // `upPath` stands for `up`: the same screen is the same handler.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [upPath, platform]);

  if (!route || !path) return <LoadingState className="h-full" />;

  const store = stores.find((s) => s.id === routeStoreId) ?? null;
  const pickable = store ? stores.filter((s) => canOpen(who, withStore(route, s.id))) : [];
  const dayStore = store ?? stores.find((s) => s.id === homeStoreId);
  const ownKey = barKeyOf(route);
  const title =
    route.name === 'me'
      ? i18n.t('next.bar.me')
      : route.name === 'meSync'
        ? i18n.t('next.sync.title')
        : ownKey
          ? i18n.t(BAR_LOOK[ownKey].label)
          : '';
  // No connection, or a server that did not answer: say so, and from
  // when the numbers on screen are.
  const notice =
    today.behind && today.readAt !== null ? (
      <OfflineNote time={clockText(today.readAt)} />
    ) : today.offline ? (
      <OfflineNote />
    ) : null;

  return (
    <Frame
      screenKey={path}
      title={title}
      store={store}
      stores={pickable}
      dateText={headerDate(dayOf(dayStore, orgZone, now), i18n.locale)}
      unsynced={unsynced}
      person={{ name: session.user.displayName, avatarUrl: session.user.avatarUrl }}
      onBack={up && !platform.hostBack ? () => go(up, { replace: true }) : null}
      onPickStore={(id) => {
        platform.tap();
        setCurrentStore(id);
        go(withStore(route, id), { replace: true });
      }}
      onOpenUnsynced={() => go({ name: 'meSync' })}
      onOpenMe={() => go({ name: 'me' })}
      topInset={platform.topInset}
      bar={bar}
      activeBar={litBarKey(who, storeId, route)}
      badges={badges}
      notice={notice}
      onGo={(to) => {
        platform.tap();
        go(to);
      }}
    >
      {route.name === 'more' ? (
        <MorePage items={moreFor(who, storeId)} onGo={(to) => go(to)} />
      ) : route.name === 'today' ? (
        <TodayPage today={today} onGo={(to) => go(to)} />
      ) : route.name === 'me' ? (
        <MeScreen unsynced={unsynced} />
      ) : route.name === 'meSync' ? (
        <MeSyncScreen />
      ) : (
        <Placeholder screen={route.name} />
      )}
    </Frame>
  );
}

/** Me, with what it shows read where it is drawn: other screens do not ask for it. */
function MeScreen({ unsynced }: { unsynced: ReturnType<typeof useUnsynced> }) {
  const me = useMe();
  const { leave, leaving } = useLeaveNext();
  if (!me) return null;
  return (
    <MePage
      me={me}
      unsynced={unsynced}
      onOpenUnsynced={() => go({ name: 'meSync' })}
      onLeave={leave}
      leaving={leaving}
    />
  );
}

function MeSyncScreen() {
  return <MeSyncPage {...useUnsentChanges()} />;
}

/** A saved address as the two parts parsePath takes. */
function splitPath(saved: string): [string, string] {
  const at = saved.indexOf('?');
  return at < 0 ? [saved, ''] : [saved.slice(0, at), saved.slice(at)];
}
