import { router } from './trpc';
import { adminRouter } from './routers/admin';
import { attendanceRouter } from './routers/attendance';
import { authRouter } from './routers/auth';
import { catalogRouter } from './routers/catalog';
import { dishesRouter } from './routers/dishes';
import { inventoryRouter } from './routers/inventory';
import { homeRouter } from './routers/home';
import { navRouter } from './routers/nav';
import { orderRouter } from './routers/order';
import { platformRouter } from './routers/platform';
import { reportRouter } from './routers/report';
import { runRouter } from './routers/run';
import { salesRouter } from './routers/sales';
import { settlementRouter } from './routers/settlement';
import { systemRouter } from './routers/system';
import { uploadRouter } from './routers/upload';

export const appRouter = router({
  admin: adminRouter,
  // 2026-11-05: clock in / out, shift roster, attendance sheet.
  attendance: attendanceRouter,
  auth: authRouter,
  catalog: catalogRouter,
  // M2.0b: menu items + recipes (BOM). Second step of the ERP
  // direction; M2.0c will use the recipe rows to auto-deduct
  // inventory on sales.
  dishes: dishesRouter,
  // M2.0a: inventory ledger (current on-hand per store-sku + stocktake +
  // wastage). First step of the ERP direction; consumption via BOM
  // (M2.0c) will be the next consumer of the same ledger.
  inventory: inventoryRouter,
  // DX-SHL-23 (2026-11-01): the bottom nav's badges.
  nav: navRouter,
  home: homeRouter,
  order: orderRouter,
  platform: platformRouter,
  // M1.15: finance reconciliation reports (cash daily / transfer / by
  // supplier). Sits next to Admin but its own router so the admin
  // bundle doesn't grow further.
  report: reportRouter,
  run: runRouter,
  // M2.0c: sales recording. Closes the ERP loop by auto-deducting
  // ingredient inventory in the same tx that logs the sale event.
  sales: salesRouter,
  // Per-store daily close: current ledger + append-only API revision history.
  settlement: settlementRouter,
  system: systemRouter,
  upload: uploadRouter,
});

export type AppRouter = typeof appRouter;
