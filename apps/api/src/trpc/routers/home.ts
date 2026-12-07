/**
 * The first screen of the new interface (roadmap P2-05).
 *
 * `home.today`: what waits for the person who asks, in every store they
 * work in (services/homeToday.ts). One query for the list on Today and
 * for the numbers on the bottom bar; `nav.counts` stays for the present
 * interface, which asks per store.
 */
import { homeToday } from '../../services/homeToday';
import { authedProcedure, router } from '../trpc';

export const homeRouter = router({
  today: authedProcedure.query(({ ctx }) => ctx.withOrg((tx) => homeToday(tx, ctx.session!))),
});
