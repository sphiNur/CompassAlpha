/**
 * The schemas of ../uiVariant.ts (which interface a person is shown),
 * apart from it so the web's startup script can import the rules without
 * the validator.
 */
import { z } from 'zod';
import { UI_VARIANTS, type SessionUi } from '../uiVariant';
import { UuidSchema } from './common';

export const UiVariantSchema = z.enum(UI_VARIANTS);

/** The session's `ui` (SessionUi). */
export const SessionUiSchema: z.ZodType<SessionUi> = z.object({
  own: UiVariantSchema.nullable(),
  stores: z.record(z.string(), UiVariantSchema),
});

/**
 * admin.setUiVariant (P2-02): which interface a store's people, or one
 * person, are shown. Null clears the setting.
 */
export const SetUiVariantInputSchema = z.object({
  target: z.discriminatedUnion('kind', [
    z.object({ kind: z.literal('store'), storeId: UuidSchema }),
    z.object({ kind: z.literal('member'), memberId: UuidSchema }),
  ]),
  variant: UiVariantSchema.nullable(),
});
export type SetUiVariantInput = z.infer<typeof SetUiVariantInputSchema>;
