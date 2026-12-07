/**
 * One person's own choice of interface (roadmap P2-02; the rules are
 * `shellVariant` in @compass/contracts). Shared by the administrator's
 * switch (admin.setUiVariant) and the person's own "back to the old
 * look" (auth.leaveNextUi), which is the same change made by the person
 * it is about.
 */
import { TRPCError } from '@trpc/server';
import { and, eq } from 'drizzle-orm';
import { schema as s, type DB } from '@compass/db';
import { asUiVariant, type UiVariant } from '@compass/contracts';
import { hub } from '../realtime/hub';
import { auditAdmin } from './adminAudit';

/** Sets it, records it, and tells the organisation's open apps. */
export async function setMemberUiVariant(
  tx: DB,
  ctx: { session?: { userId: string; orgId: string } | null },
  memberId: string,
  variant: UiVariant | null,
  by: 'admin' | 'self',
): Promise<void> {
  const orgId = ctx.session!.orgId;
  const [member] = await tx
    .select({ uiVariant: s.members.uiVariant })
    .from(s.members)
    .where(and(eq(s.members.id, memberId), eq(s.members.orgId, orgId)))
    .limit(1);
  if (!member) throw new TRPCError({ code: 'NOT_FOUND', message: 'admin.errors.memberNotFound' });
  const was = asUiVariant(member.uiVariant);
  if (was === variant) return;
  await tx
    .update(s.members)
    .set({ uiVariant: variant, updatedAt: new Date() })
    .where(and(eq(s.members.id, memberId), eq(s.members.orgId, orgId)));
  await auditAdmin(tx, ctx, 'admin.member.setUi', 'member', memberId, {
    memberId,
    variant,
    was,
    ...(by === 'self' ? { self: true } : {}),
  });
  // The person's open app reads its session again and draws the other one.
  hub.publish(orgId, { type: 'people.changed', orgId });
}
