/**
 * Which of the two interfaces a person is shown (roadmap P2-02, 2026-12).
 *
 * The app has its present interface ("classic") and one being built
 * beside it ("next", `apps/web/src/next/`). Both read and write the same
 * data, so the choice is only about what is drawn, and can be taken back
 * at any time.
 *
 * The setting lives in two places:
 *   - on the person (`auth.members.ui_variant`);
 *   - on a store (`inventory.stores.ui_variant`), for the people who work
 *     in it.
 *
 * Three rules, in this order:
 *   1. The person has their own setting: that one.
 *   2. They have none and are a person of the store: the setting of the
 *      store they are working in right now.
 *   3. Anyone else, and any store without a setting: classic.
 *
 * "A person of the store" is someone with no role across the organisation
 * who does not do the buying. A buyer goes round every store's order in
 * one trip, and an administrator sees them all: their interface cannot
 * follow one store, so it is set on the person.
 *
 * No zod here: the web's startup script imports this file, and the
 * schemas (schemas/uiVariant.ts) would bring the validator with them.
 */

export const UI_VARIANTS = ['classic', 'next'] as const;
export type UiVariant = (typeof UI_VARIANTS)[number];

/** What everyone is shown when nothing says otherwise. */
export const DEFAULT_UI_VARIANT: UiVariant = 'classic';

/** A stored value as a variant; anything else (null, a value from a later
 *  release) reads as "not set". */
export function asUiVariant(value: unknown): UiVariant | null {
  return value === 'classic' || value === 'next' ? value : null;
}

/**
 * The part of the session that says which interface to draw. The server
 * has applied "who follows their store": `stores` is empty for a person
 * who does not, and holds only the stores that have a setting.
 */
export interface SessionUi {
  /** The person's own setting; null follows the store, or the default. */
  own: UiVariant | null;
  /** Store id → that store's setting, for a person of the store. */
  stores: Record<string, UiVariant>;
}

/** The permission that makes someone a buyer (see the file comment). */
export const BUYER_PERMISSION_KEY = 'run.purchase';

/** Rule 2's "a person of the store". */
export function followsStoreUi(person: {
  hasOrgWideRole: boolean;
  permissions: ReadonlySet<string> | readonly string[];
}): boolean {
  const keys = person.permissions;
  const buys = Array.isArray(keys)
    ? keys.includes(BUYER_PERMISSION_KEY)
    : (keys as ReadonlySet<string>).has(BUYER_PERMISSION_KEY);
  return !person.hasOrgWideRole && !buys;
}

/** The session's part, from the stored settings. */
export function sessionUi(input: {
  own: unknown;
  followsStore: boolean;
  stores: ReadonlyArray<{ id: string; uiVariant: unknown }>;
}): SessionUi {
  const stores: Record<string, UiVariant> = {};
  if (input.followsStore) {
    for (const store of input.stores) {
      const variant = asUiVariant(store.uiVariant);
      if (variant) stores[store.id] = variant;
    }
  }
  return { own: asUiVariant(input.own), stores };
}

/**
 * The interface to draw for a session, in the store the person is
 * working in (null: none picked, or "all stores"). A session from before
 * P2-02 has no `ui` and draws the classic one.
 */
export function shellVariant(
  ui: SessionUi | null | undefined,
  currentStoreId: string | null | undefined,
): UiVariant {
  if (!ui) return DEFAULT_UI_VARIANT;
  if (ui.own) return ui.own;
  if (currentStoreId) return ui.stores[currentStoreId] ?? DEFAULT_UI_VARIANT;
  return DEFAULT_UI_VARIANT;
}
