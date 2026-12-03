/**
 * Market run event catalog. Same contract as order (docs/EVENT_CATALOG.md):
 * append-only; optional fields only, each with its meaning when absent;
 * a new TYPE for anything else.
 */

interface BaseEvent {
  streamId: string;
  seq: number;
  occurredAt: Date;
  actorUserId: string | null;
  actorMemberId: string | null;
  correlationId?: string | undefined;
  causationId?: string | undefined;
}

export type StoreSplitPayload = {
  storeId: string;
  qty: string;
  unitPrice?: string;
  paymentMethod?: 'cash' | 'transfer';
};

export type RunEvent =
  | (BaseEvent & {
      type: 'RunPlanned';
      payload: {
        orgId: string;
        runDate: string;
        runIndex: number;
        sessionIds: string[];
        plannedItems: Array<{ skuId: string; qty: string }>;
        purchaserMemberId: string;
      };
    })
  | (BaseEvent & {
      type: 'PurchaseStarted';
      payload: Record<string, never>;
    })
  | (BaseEvent & {
      type: 'ItemPurchased';
      payload: {
        skuId: string;
        supplierId: string | null;
        unitPrice: string;
        actualQty: string;
        receiptPhotoUrl: string | null;
        storeSplits: StoreSplitPayload[];
        /**
         * M1.14 (2026-05-08): per-item payment method. Same run can mix
         * cash and transfer items — purchaser pays Apple in cash at the
         * stall, then wires Beef to the meat supplier. The totals
         * downstream aggregate by method (so the chain owner can
         * reconcile separately against bank statements vs. petty cash).
         *
         * Optional in the type signature so legacy events that predate
         * this field continue to apply cleanly. `applyRun` defaults
         * missing values to `'cash'` — that's the historical assumption
         * since the original system had no concept of transfers.
         */
        paymentMethod?: 'cash' | 'transfer';
        /**
         * The price was 5× or more away from the last one paid and the
         * purchaser, shown both, said it is right. Absent otherwise,
         * and on every event from before 2026-10.
         */
        priceConfirmed?: true;
      };
    })
  | (BaseEvent & {
      type: 'ItemUnavailable';
      payload: { skuId: string; note: string };
    })
  | (BaseEvent & {
      type: 'DeliveryStarted';
      payload: Record<string, never>;
    })
  | (BaseEvent & {
      type: 'StoreDelivered';
      payload: { storeId: string; deliveredByUserId: string };
    })
  | (BaseEvent & {
      type: 'StoreItemConfirmed';
      payload: {
        storeId: string;
        skuId: string;
        status: 'ok' | 'short' | 'wrong' | 'quality';
        note: string | null;
        photoUrl: string | null;
        /**
         * 2026-10-21 CA-06: how much of this store's split actually
         * arrived usable, as a decimal string (0 ≤ receivedQty ≤ split
         * qty). Only meaningful for non-ok statuses — 'short' always
         * carries it, 'wrong'/'quality' default to "0". Absent on 'ok'
         * (full split) and on every event written before this field
         * existed, which the inventory projection books as the full split
         * qty exactly as it always did.
         */
        receivedQty?: string | null;
      };
    })
  | (BaseEvent & {
      type: 'StoreConfirmed';
      payload: { storeId: string; confirmedByUserId: string };
    })
  | (BaseEvent & {
      type: 'RunFinished';
      payload: {
        /**
         * ITEMS-ONLY purchase money (every purchased SKU line priced at
         * COALESCE(per-store override, item price)). Off-catalog expenses
         * were never part of it, and 2026-10-21 CA-11 keeps that meaning
         * unchanged so the frozen `market_runs_v.actual_total` column means
         * the same thing for old and new runs. The run's money total is
         * `itemsTotal + expensesTotal` (see below).
         */
        totalActual: string;
        /**
         * 2026-10-21 CA-11: the one purchase-money definition, explicit.
         * `itemsTotal` equals `totalActual`; `expensesTotal` is the sum of
         * the run's active off-catalog expenses. Optional so events
         * written before this field still parse — consumers recompute
         * from the read model when absent.
         */
        itemsTotal?: string;
        expensesTotal?: string;
        /**
         * M1.14: cash / transfer breakdown of `totalActual`. Both are
         * optional on the type so events emitted before this field
         * existed (where everything was implicitly cash) still parse;
         * the projection treats missing fields as "all cash".
         * `totalCash + totalTransfer` should equal `totalActual` (modulo
         * decimal rounding, which is why we keep `totalActual` as the
         * canonical sum).
         */
        totalCash?: string;
        totalTransfer?: string;
      };
    })
  | (BaseEvent & {
      type: 'RunCancelled';
      // M1.7 (2026-05-07): reason is optional now. Old events on
      // existing streams carry a non-null string; new cancels may
      // arrive with null when the operator left the field blank.
      payload: { reason: string | null };
    })
  // ---- Post-finish amendment (2026-07-06) ------------------------------
  // A super-admin (permission `run.amend`) corrects an already-finished
  // run. RunReopened brackets the start (finished → amending), the normal
  // edit events fire in between, RunRefinalized closes it (amending →
  // finished) carrying freshly recomputed totals. The reason on
  // RunReopened is the audit anchor for "why was a closed run touched".
  | (BaseEvent & {
      type: 'RunReopened';
      payload: { reason: string; byMemberId: string };
    })
  // ---- Purchase-date correction (2026-07-30) ---------------------------
  // `runDate` was written exactly once, by RunPlanned, and no code path
  // ever changed it. It is the date the run was CREATED, which is only
  // the date the shopping happened when both fall on the same day — a run
  // opened on the 23rd and closed on the 30th books the whole spend under
  // the 23rd. Since history groups and totals by this field, a wrong
  // value silently misattributes a day's spend and cannot be corrected.
  //
  // Same permission as the other post-finish corrections (`run.amend`):
  // moving a run between dates moves money between reporting periods, so
  // it belongs behind the same door as amending a settled run.
  | (BaseEvent & {
      type: 'RunDateChanged';
      payload: {
        /** YYYY-MM-DD. */
        runDate: string;
        /** The value being replaced, so the audit trail is self-contained. */
        previousRunDate: string | null;
        /**
         * 2026-10-23: the run's number within its new day. Every day numbers
         * its runs 0, 1, 2… (unique per org + date), so a run moved onto a
         * day that already has its number used to be refused. Set by the
         * server to the next free number; absent on older events (the
         * number was kept).
         */
        runIndex?: number;
        byMemberId: string;
      };
    })
  | (BaseEvent & {
      type: 'RunRefinalized';
      // Same shape as RunFinished's totals — recomputed from the amended
      // state so cash + transfer = total holds after the correction.
      payload: {
        /** Items-only, same meaning as RunFinished.totalActual. */
        totalActual: string;
        totalCash: string;
        totalTransfer: string;
        /** 2026-10-21 CA-11: see RunFinished. Optional for old events. */
        itemsTotal?: string;
        expensesTotal?: string;
        byMemberId: string;
      };
    })
  // ---- Reversal / "undo" events (added 2026-05-03) ---------------------
  // Event sourcing: we never delete or rewrite events. Reversal is a NEW
  // forward event that collapses a previous decision. The `applyRun`
  // reducer interprets these to roll the in-memory state back. The
  // append-only ledger therefore preserves a complete audit of who
  // decided what AND who changed their mind.
  | (BaseEvent & {
      // Replaces the data captured in a prior ItemPurchased for the same
      // SKU. Allowed in `purchasing` (always) and in `delivering` when
      // none of this SKU's destination stores have been delivered yet.
      type: 'PurchaseRevised';
      payload: {
        skuId: string;
        supplierId: string | null;
        unitPrice: string;
        actualQty: string;
        receiptPhotoUrl: string | null;
        storeSplits: StoreSplitPayload[];
        // Why we're revising — short free-text, ≤500 chars. '' when the
        // person gave none (allowed since 2026-12; every earlier event
        // has one).
        reason: string;
        // M1.14: payment method may also be revised (e.g. operator
        // realised they paid by transfer not cash). Optional for
        // legacy events — applyRun defaults to 'cash'.
        paymentMethod?: 'cash' | 'transfer';
        /**
         * The price was 5× or more away from the last one paid and the
         * purchaser, shown both, said it is right. Absent otherwise,
         * and on every event from before 2026-10.
         */
        priceConfirmed?: true;
      };
    })
  | (BaseEvent & {
      // Restores a SKU previously marked unavailable back to pending.
      // The original ItemUnavailable event remains in the log.
      type: 'UnavailableUndone';
      payload: { skuId: string; reason: string };
    })
  | (BaseEvent & {
      // BUY-5 (2026-10-30): the purchaser will not buy the extra demand
      // that arrived after this item was bought or marked unavailable.
      type: 'TopUpDismissed';
      payload: { skuId: string; qty: string; note: string };
    })
  | (BaseEvent & {
      // Reverts a previously-purchased SKU back to pending. Used when
      // the purchaser realises after the fact that a recorded buy was
      // wrong (mistapped wrong row, decided not to buy after all,
      // returning to supplier, etc.). Blocked once any destination
      // store has accepted delivery — same rule as RevisePurchase.
      // The original ItemPurchased event remains in the audit log.
      type: 'PurchaseUndone';
      payload: { skuId: string; reason: string };
    })
  | (BaseEvent & {
      // Retracts a StoreDelivered for a store that has not yet been
      // confirmed. Used when the dispatcher tapped the wrong store row.
      type: 'StoreDeliveryUndone';
      payload: { storeId: string; reason: string };
    })
  | (BaseEvent & {
      // Retracts PurchaseStarted, allowed only if NO item has been
      // purchased OR marked unavailable yet — i.e. nothing real has
      // happened since starting the purchase phase. Run goes back to
      // `planned`.
      type: 'PurchaseStartUndone';
      payload: { reason: string };
    })
  | (BaseEvent & {
      // Retracts DeliveryStarted, allowed only if no StoreDelivered has
      // been emitted. Run goes back to `purchasing`.
      type: 'DeliveryStartUndone';
      payload: { reason: string };
    })
  // ---- Mid-run additions (M3.31 A.2, 2026-05-18) -----------------------
  | (BaseEvent & {
      // Attaches additional approved order sessions to an existing run.
      // Allowed in `planned` and `purchasing` (NOT once delivering — by
      // that point splits are baked into store delivery plans and adding
      // demand mid-stream would be opaque).
      //
      // `addedPlannedItems` is the AGGREGATED qty delta the projector
      // applies on top of existing plannedQty. SKUs already present in
      // the run grow; new SKUs get fresh pending rows. Purchased rows
      // keep their purchasedQty/unitPrice; only plannedQty changes.
      type: 'SessionsAttachedToRun';
      payload: {
        sessionIds: string[];
        addedPlannedItems: Array<{ skuId: string; qty: string }>;
      };
    })
  | (BaseEvent & {
      // Removes one still-pending order session from an active run.
      // The matching order stream receives EjectedFromRun in the same
      // transaction, returning the store submission to approved/review
      // state. Only pending SKU rows may be reduced; once a SKU has
      // been bought or marked unavailable the purchaser must undo that
      // item first.
      type: 'SessionEjectedFromRun';
      payload: {
        sessionId: string;
        removedPlannedItems: Array<{ skuId: string; qty: string }>;
        reason: string | null;
        byMemberId: string;
      };
    })
  // ---- Purchaser-initiated additions (M3.41, 2026-05-21) ---------------
  | (BaseEvent & {
      /**
       * Mid-run addition: the purchaser bought a SKU that was NOT part of
       * the originally-aggregated demand. Different stream-of-evidence
       * than ItemPurchased — the reducer creates a brand-new RunItemState
       * with `addedByPurchaser=true` so reports can separate "what was
       * asked for" from "what was bought beyond the ask".
       *
       * Off-catalog items DON'T use this — there's a separate informational
       * "其他物品" flow on the session side (M3.16-C / M3.37). This event
       * always references an existing SKU id.
       *
       * Guards (enforced in decide/purchasing.ts):
       *   - status ∈ {planned, purchasing}, or amending with run.amend
       *   - actor has run.purchase
       *   - SKU not already in state.items (use RevisePurchase to grow
       *     an existing row instead)
       *   - all storeSplits.storeId already involved in the run (no
       *     surprise-attach of new stores; that path is AttachSessions)
       *   - splitSum === actualQty within TOLERANCE
       *   - reason is required (auditable explanation of why it wasn't
       *     in the original order)
       */
      type: 'PurchaserItemAdded';
      payload: {
        skuId: string;
        supplierId: string | null;
        unitPrice: string;
        actualQty: string;
        receiptPhotoUrl: string | null;
        storeSplits: StoreSplitPayload[];
        paymentMethod: 'cash' | 'transfer';
        /** Free-text — why this SKU wasn't on the original order. ≤500. */
        reason: string;
        byMemberId: string;
        /**
         * The price was 5× or more away from the last one paid and the
         * purchaser, shown both, said it is right. Absent otherwise,
         * and on every event from before 2026-10.
         */
        priceConfirmed?: true;
      };
    })
  // ---- Off-catalog expenses (M3.44, 2026-05-22) -----------------------
  // The purchaser records something that isn't in the SKU catalog — a
  // one-off item ("a bag of napkins from the bazaar"), a shared cost
  // ("porter fee"), a vendor surcharge, a taxi back to the storehouse.
  // Distinct from PurchaserItemAdded (M3.41) because there's no SKU
  // foreign key: free-text `label` + optional `unitHint` carry the
  // identity. Different report aggregation too — these never write to
  // price_history (they're singletons, no meaningful price trend).
  //
  // expenseId is CLIENT-generated (FE picks a UUID before submitting)
  // so the same logical addition replays idempotently and the FE knows
  // the id without waiting for a roundtrip. Subsequent
  // RunExpenseRemoved references the same id.
  | (BaseEvent & {
      type: 'RunExpenseAdded';
      payload: {
        expenseId: string;
        /** Free-text identity, 1..200 chars after trim. */
        label: string;
        /** Optional unit hint ("trip", "pack", null for lump-sum). */
        unitHint: string | null;
        /** Defaults to "1" for lump-sum expenses. */
        qty: string;
        /** unitPrice * qty = total. For lump-sums qty=1 and unitPrice=total. */
        unitPrice: string;
        /** How the cost is allocated across the run's stores. Sum == qty. */
        storeSplits: Array<{ storeId: string; qty: string }>;
        paymentMethod: 'cash' | 'transfer';
        receiptPhotoUrl: string | null;
        /** Free-text — why this was added. ≤500. */
        reason: string;
        byMemberId: string;
      };
    })
  | (BaseEvent & {
      // Soft-delete an expense before the run is finished. The
      // RunExpenseAdded event stays in the log — this is a NEW event
      // that flips the read-model row's removed_at. Audit query can
      // still see "X added 50k UZS porter fee, then removed it 3 min
      // later with reason='wrong store'".
      type: 'RunExpenseRemoved';
      payload: {
        expenseId: string;
        reason: string;
        byMemberId: string;
      };
    })
  // ---- Run-level claim (C.2, M3.38, 2026-05-19) -----------------------
  // Mirrors the order-session claim (M3.19 + M3.22). A run can be
  // claimed by exactly one purchaser at a time during the planned →
  // purchasing → delivering window. The worker auto-releases stale
  // claims after CLAIM_TIMEOUT_MINUTES. No command checks the claim:
  // runs are collaborative (review RUNAPI-17), and no client claims a
  // run any more (BUY-20). The events stay readable for old streams.
  | (BaseEvent & {
      type: 'RunClaimed';
      payload: { byMemberId: string };
    })
  | (BaseEvent & {
      type: 'RunClaimReleased';
      /** Discriminated by `reason`:
       *  - `manual` / `pagehide` — self-release by the claimer.
       *  - `override` — another purchaser forced a take-over via the
       *    banner button. `byMemberId` is the overrider.
       *  - `timeout` — worker's stale-claim sweep released after idle.
       *    `byMemberId` is null (no human actor).
       *  Projection snapshots `previousClaimerMemberId` on override /
       *  timeout so the next purchaser's banner can show "X → Y". */
      payload:
        | { byMemberId: string; reason: 'manual' | 'pagehide' | 'override' }
        | { byMemberId: null; reason: 'timeout' };
    });
