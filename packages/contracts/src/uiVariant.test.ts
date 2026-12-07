import { describe, expect, it } from 'bun:test';
import { SessionUiSchema, SetUiVariantInputSchema } from './schemas/uiVariant';
import { asUiVariant, followsStoreUi, sessionUi, shellVariant } from './uiVariant';

const A = '00000000-0000-4000-8000-00000000000a';
const B = '00000000-0000-4000-8000-00000000000b';

describe('shellVariant: the three rules', () => {
  it('1. the person’s own setting wins, either way', () => {
    expect(shellVariant({ own: 'next', stores: { [A]: 'classic' } }, A)).toBe('next');
    expect(shellVariant({ own: 'classic', stores: { [A]: 'next' } }, A)).toBe('classic');
    expect(shellVariant({ own: 'next', stores: {} }, null)).toBe('next');
  });

  it('2. without one, a person of the store follows the store they are working in', () => {
    const ui = { own: null, stores: { [A]: 'next' as const } };
    expect(shellVariant(ui, A)).toBe('next');
    // The other store has no setting.
    expect(shellVariant(ui, B)).toBe('classic');
  });

  it('3. anything else is classic', () => {
    expect(shellVariant({ own: null, stores: {} }, A)).toBe('classic');
    expect(shellVariant({ own: null, stores: { [A]: 'next' } }, null)).toBe('classic');
    // A session saved by a build from before the field existed.
    expect(shellVariant(undefined, A)).toBe('classic');
    expect(shellVariant(null, A)).toBe('classic');
  });
});

describe('who follows their store', () => {
  it('store staff and a store manager do', () => {
    expect(followsStoreUi({ hasOrgWideRole: false, permissions: ['order.draft'] })).toBe(true);
    expect(followsStoreUi({ hasOrgWideRole: false, permissions: new Set(['order.approve']) })).toBe(
      true,
    );
  });

  it('a buyer does not, though the role is held at stores', () => {
    expect(followsStoreUi({ hasOrgWideRole: false, permissions: ['run.purchase'] })).toBe(false);
    expect(followsStoreUi({ hasOrgWideRole: false, permissions: new Set(['run.purchase']) })).toBe(
      false,
    );
  });

  it('nor does anyone with a role across the organisation', () => {
    expect(followsStoreUi({ hasOrgWideRole: true, permissions: ['order.draft'] })).toBe(false);
  });
});

describe('sessionUi', () => {
  const stores = [
    { id: A, uiVariant: 'next' },
    { id: B, uiVariant: null },
  ];

  it('lists only stores that have a setting, and only for a person of the store', () => {
    expect(sessionUi({ own: null, followsStore: true, stores })).toEqual({
      own: null,
      stores: { [A]: 'next' },
    });
    expect(sessionUi({ own: null, followsStore: false, stores })).toEqual({
      own: null,
      stores: {},
    });
  });

  it('keeps the person’s own setting either way', () => {
    expect(sessionUi({ own: 'classic', followsStore: true, stores }).own).toBe('classic');
    expect(sessionUi({ own: 'next', followsStore: false, stores }).own).toBe('next');
  });

  it('reads a value it does not know as "not set"', () => {
    expect(asUiVariant('v3')).toBeNull();
    expect(asUiVariant(undefined)).toBeNull();
    const ui = sessionUi({ own: 'v3', followsStore: true, stores: [{ id: A, uiVariant: 'v3' }] });
    expect(ui).toEqual({ own: null, stores: {} });
    expect(SessionUiSchema.parse(ui)).toEqual(ui);
  });
});

describe('SetUiVariantInputSchema', () => {
  it('takes a store or a person, and null to clear', () => {
    const store = { target: { kind: 'store', storeId: A }, variant: 'next' };
    const member = { target: { kind: 'member', memberId: B }, variant: null };
    expect(SetUiVariantInputSchema.parse(store) as unknown).toEqual(store);
    expect(SetUiVariantInputSchema.parse(member) as unknown).toEqual(member);
    expect(() => SetUiVariantInputSchema.parse({ ...store, variant: 'v3' })).toThrow();
    expect(() =>
      SetUiVariantInputSchema.parse({ target: { kind: 'org' }, variant: 'next' }),
    ).toThrow();
  });
});
