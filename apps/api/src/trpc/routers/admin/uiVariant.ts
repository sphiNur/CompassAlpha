/**
 * Which of the two interfaces a store's people, or one person, are shown
 * (roadmap P2-02; the rules are `shellVariant` in @compass/contracts).
 *
 * Both interfaces read and write the same data, so this changes only
 * what is drawn. It is still an organisation-wide decision (a store's
 * setting moves everyone who works there), so it takes `org.admin` from
 * a grant across the organisation, and every change is in the audit.
 */
import { and, eq } from 'drizzle-orm';
import { schema as s } from '@compass/db';
import { SetUiVariantInputSchema, asUiVariant } from '@compass/contracts';
import { authedProcedure } from '../../trpc';
import { auditAdmin } from '../../../services/adminAudit';
import { setMemberUiVariant } from '../../../services/uiVariant';
import { requireGlobalOrgAdmin } from './guards';
import { broadcastPeople } from './notify';
import { orgRowOr404 } from './orgRows';

export const uiVariantProcedures = {
  setUiVariant: authedProcedure.input(SetUiVariantInputSchema).mutation(async ({ ctx, input }) => {
    await requireGlobalOrgAdmin(ctx);
    return ctx.withOrg(async (tx) => {
      const orgId = ctx.session!.orgId;
      if (input.target.kind === 'member') {
        await setMemberUiVariant(tx, ctx, input.target.memberId, input.variant, 'admin');
        return { variant: input.variant };
      }
      const { storeId } = input.target;
      const store = await orgRowOr404(tx, s.stores, orgId, storeId, 'admin.errors.storeNotFound');
      const was = asUiVariant(store.uiVariant);
      if (was !== input.variant) {
        await tx
          .update(s.stores)
          .set({ uiVariant: input.variant, updatedAt: new Date() })
          .where(and(eq(s.stores.id, storeId), eq(s.stores.orgId, orgId)));
        await auditAdmin(tx, ctx, 'admin.store.setUi', 'store', storeId, {
          storeId,
          variant: input.variant,
          was,
        });
        // People, not the catalog: it is their sessions that change.
        broadcastPeople(orgId);
      }
      return { variant: input.variant };
    });
  }),
};
