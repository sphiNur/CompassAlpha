/**
 * Which of the two interfaces a store's people, or one person, are shown
 * (roadmap P2-02, 2026-12). Only an administrator of the organisation
 * sees these two controls; the server checks the same.
 *
 * The rules (the person's own choice, else their store's, else the old
 * look) are `shellVariant` in @compass/contracts.
 */
import { Field, Select, Switch, useConfirm, useToast } from '@compass/ui';
import { asUiVariant } from '@compass/contracts/uiVariant';
import { useI18n } from '../../hooks/useI18n';
import { useErrToast } from '../../hooks/useErrToast';
import { trpc } from '../../lib/trpc';

function useSetUiVariant() {
  const utils = trpc.useUtils();
  const toast = useToast();
  const errToast = useErrToast();
  const i18n = useI18n();
  return trpc.admin.setUiVariant.useMutation({
    onSuccess: () => {
      void utils.admin.storeList.invalidate();
      void utils.admin.memberList.invalidate();
      toast.success(i18n.t('admin.ui.saved'));
    },
    onError: errToast('common.errors.actionFailed'),
  });
}

/** The switch in a store's settings: its people are shown the new look. */
export function StoreUiVariantSwitch({
  storeId,
  storeName,
  value,
}: {
  storeId: string;
  storeName: string;
  value: string | null | undefined;
}) {
  const i18n = useI18n();
  const confirm = useConfirm();
  const set = useSetUiVariant();
  return (
    <Switch
      data-testid="store-ui-next"
      label={i18n.t('admin.ui.storeNext')}
      hint={i18n.t('admin.ui.storeNextHint')}
      checked={asUiVariant(value) === 'next'}
      disabled={set.isPending}
      onChange={async (e) => {
        const on = e.target.checked;
        // Turning it on moves everyone who works there: ask first.
        if (on) {
          const ok = await confirm({
            title: i18n.t('admin.ui.confirmStore', { name: storeName }),
            body: i18n.t('admin.ui.confirmStoreBody'),
            confirmLabel: i18n.t('admin.ui.turnOn'),
          });
          if (!ok) return;
        }
        set.mutate({ target: { kind: 'store', storeId }, variant: on ? 'next' : null });
      }}
    />
  );
}

/** The choice on a person's card: their own look, or none. */
export function MemberUiVariantField({ memberId }: { memberId: string }) {
  const i18n = useI18n();
  const set = useSetUiVariant();
  // The list the People page already holds.
  const members = trpc.admin.memberList.useQuery();
  const value = asUiVariant(members.data?.find((m) => m.memberId === memberId)?.uiVariant);
  return (
    <Field label={i18n.t('admin.ui.memberLabel')} hint={i18n.t('admin.ui.memberHint')}>
      <Select
        data-testid="member-ui-variant"
        value={value ?? ''}
        disabled={set.isPending || !members.data}
        onChange={(e) =>
          set.mutate({
            target: { kind: 'member', memberId },
            variant: asUiVariant(e.target.value),
          })
        }
      >
        <option value="">{i18n.t('admin.ui.optionUnset')}</option>
        <option value="next">{i18n.t('admin.ui.optionNext')}</option>
        <option value="classic">{i18n.t('admin.ui.optionClassic')}</option>
      </Select>
    </Field>
  );
}
