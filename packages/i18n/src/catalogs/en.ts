/**
 * English catalog — source of truth.
 *
 * The `CatalogKey` type is `keyof typeof en`, and zh.ts / ru.ts / uz.ts
 * are `satisfies Record<CatalogKey, string>`, so every key here must be
 * translated in all three or the type-check fails. New keys land here
 * first.
 *
 * At run time a key missing from the active locale falls back through
 * en, then ru, zh and uz (`TAIL` in ../index.ts); with the type-check
 * above that should never happen.
 *
 * The rules every catalog follows (placeholders, Uzbek ʻ/ʼ, plurals,
 * full-width punctuation in zh, the glossary, no developer terms) are
 * in ../__tests__/catalog-lint.test.ts, a CI gate.
 */
export const en = {
  // ── 1. Navigation ──────────────────────────────────────────────
  'nav.order': 'Order',
  'nav.approve': 'Review',
  'nav.run': 'Run',
  'nav.confirm': 'Receiving',
  'nav.history': 'History',
  'nav.settlement': 'Daily close',
  'nav.admin': 'Admin',
  // D17 (2026-10-31): bottom-nav labels only. Seven tabs share 360 px, about
  // 47 px each at 11 px; the full nav.* names stay for screen readers.
  'nav.short.order': 'Order',
  'nav.short.approve': 'Review',
  'nav.short.run': 'Run',
  'nav.short.history': 'History',
  'nav.short.settlement': 'Close',
  'nav.short.sales': 'Sales',
  'nav.short.confirm': 'Receive',
  'nav.short.admin': 'Admin',

  // ── 2. Common ──────────────────────────────────────────────────
  'app.update.title': 'A new version is ready',
  'common.cancel': 'Cancel',
  // UI-08: what @compass/ui's ConfirmSheet and SearchInput show by default.
  'common.reason': 'Reason',
  'common.addNoteOptional': '+ Add note (optional)',
  'common.clearSearch': 'Clear search',
  // Review MWB-10 / MWB-03 / MWB-07 (modern-web-guidance): said by the kit's
  // busy buttons, and the toast stack's region name and its action suffix.
  'common.busy': 'Please wait…',
  'common.notifications': 'Notifications',
  'common.actionsAvailable': 'Actions available',
  // Review MWA-07 (V5): beside a required field's label, and why a confirm waits.
  'common.requiredMark': '(required)',
  'common.enterReason': 'Enter a reason.',
  // Review MWB-05 / MWB-07 (V6): the close button of an error toast.
  'common.closeNotification': 'Close notification',
  // MWG review (2026-11-15, dialog): the ✕ in every sheet's header.
  'common.close': 'Close',
  // M2.0b: shared bits used by the dishes editor (and reusable
  // anywhere a CRUD section needs them).
  'common.archive': 'Archive',
  'common.discard': 'Discard',
  'common.archived': 'archived',
  'common.unarchive': 'Unarchive',
  'common.remove': 'Remove',
  'common.save': 'Save',
  'common.retry': 'Retry',
  'common.refresh': 'Refresh',
  'common.loading': 'Loading…',
  'common.errorUnknown': 'Unknown error',
  'common.priceThousands': '{n}K',
  // 2026-07-30: QtyControl lives in @compass/ui (no i18n dep) and had
  // these frozen in English. Bridged via app/UiLabelsBridge.tsx.
  'qty.decrement': 'Decrease',
  'qty.increment': 'Increase',
  'qty.pickAria': 'Quantity {value} — tap for quick amounts',
  'qty.groupAria': '{item} quantity',
  'a11y.results.products': '{n, plural, one {# product found} other {# products found}}',
  'a11y.results.items': '{n, plural, one {# item shown} other {# items shown}}',
  'qty.setTitle': 'Set quantity',
  'qty.unitIs': 'Unit: {unit}',
  'qty.custom': 'Custom',
  'qty.setValue': 'Set {value}',
  'qty.enterNumber': 'Enter a number',
  'qty.atLeast': 'Enter {min} or more',
  'qty.atMost': 'Enter {max} or less',
  'qty.notMultiple': 'Enter a multiple of {step}',
  'qty.maxDecimals': 'At most {decimals, plural, one {# decimal} other {# decimals}}',
  'number.invalid': 'Not a number — write it like 1500 or 1.5.',
  'photo.label': 'Receipt photo',
  'photo.remove': 'Remove photo',
  'photo.hint': 'Tap to take a photo',
  'photo.uploading': 'Uploading…',
  'photo.uploadFailed': 'The photo did not upload. Try again.',
  'common.create': 'Create',
  'common.edit': 'Edit',
  'common.delete': 'Delete',
  'catalog.category.new': 'New category',
  'admin.errors.categorySlugInvalid': 'Use lowercase letters, digits and "-" only.',
  'catalog.names.atLeastOne': 'A name in at least one language.',
  'catalog.confirm.discardEdits': 'Discard the changes you have not saved?',
  'catalog.category.edit': 'Edit category',
  'catalog.category.emptyTitle': 'No categories',
  'catalog.category.emptyBody': 'Used to group products on the order page.',
  'catalog.sku.new': 'New product',
  'catalog.sku.edit': 'Edit product',
  'catalog.supplier.new': 'New supplier',
  'catalog.supplier.edit': 'Edit supplier',
  'catalog.supplier.emptyTitle': 'No suppliers',
  'catalog.supplier.emptyBody': 'Track who you buy from at the market.',
  'catalog.category.meta': 'Short code {slug} · order {sort}',
  'catalog.sku.stepMeta': 'order step {step}',
  'catalog.supplier.tgPlaceholder': 'username (without @)',
  'catalog.readOnlyHint': 'Only workspace admins can change the catalog.',
  'catalog.import.button': 'Import…',
  'catalog.import.title': 'Import from another workspace',
  'catalog.import.explain':
    'Copies categories and products (names, units, steps, images) and, if you choose, suppliers. Prices, purchase history and stock stay in the other workspace. Anything already here is skipped — nothing here is changed or deleted.',
  'catalog.import.source': 'Copy from',
  'catalog.import.sourcePlaceholder': 'Choose a workspace',
  'catalog.import.noSources': 'You are not an admin of any other workspace.',
  'catalog.import.includeSuppliers': 'Also copy suppliers',
  'catalog.import.previewCategories': 'Categories: {n} new, {m} already here',
  'catalog.import.previewProducts': 'Products: {n} new, {m} already here',
  'catalog.import.previewSuppliers': 'Suppliers: {n} new, {m} already here',
  'catalog.import.nothingNew': 'Everything is already here.',
  'catalog.import.submit': 'Import',
  'catalog.import.done':
    'Imported {skus, plural, one {# product} other {# products}}, {categories, plural, one {# category} other {# categories}}, {suppliers, plural, one {# supplier} other {# suppliers}}',
  'admin.store.new': 'New store',
  'admin.store.unavailableTitle': 'Store not available',
  'admin.store.unavailableBody': 'It may have been archived, or you no longer have access to it.',
  'admin.store.backToList': 'Back to stores',
  'admin.store.emptyTitle': 'No stores',
  'admin.store.emptyBody': 'Create one with the button above, then add your team.',
  'admin.store.confirmArchive': 'Archive "{name}"?',
  'admin.store.confirmArchiveBusy':
    '{name} still has {orders, plural, one {# open order} other {# open orders}} and {runs, plural, one {# run} other {# runs}} under way. They stay as they are after archiving. Archive anyway?',
  'admin.store.confirmPause':
    'Pause "{name}"? No orders can be placed for it until it is active again.',
  'admin.store.confirmPauseBusy':
    '{name} still has {orders, plural, one {# open order} other {# open orders}} and {runs, plural, one {# run} other {# runs}} under way. They stay as they are, but no new orders can be placed until the store is active again. Pause anyway?',
  'admin.store.tabTeam': 'Team',
  'admin.store.tabInventory': 'Inventory',
  'admin.store.tabSales': 'Sales',
  'admin.store.tabSettings': 'Settings',
  'nav.primaryAriaLabel': 'Main sections',
  // Owner, 2026-11-14: a bottom bar of four tabs + More when a member
  // sees more than five; More opens the rest in a sheet.
  'nav.more': 'More',
  'nav.short.more': 'More',
  'nav.moreAria': 'More sections',
  'nav.moreCurrentAria': 'More sections, now: {label}',
  'nav.badge.inside': '{label}, something inside is waiting',
  'admin.store.createHint':
    'You can set the default role and other settings after the store is created — open it from the list and switch to the Settings tab.',
  // P2-02 (2026-12): who is shown the second interface.
  'admin.ui.storeNext': 'New look of the app',
  'admin.ui.storeNextHint':
    'For the people who work in this store. Purchasers and admins are switched one by one.',
  'admin.ui.confirmStore': 'Show the new look to everyone at {name}?',
  'admin.ui.confirmStoreBody':
    'They see it the next time they open the app. Each of them can go back to the old look on their own.',
  'admin.ui.turnOn': 'Turn on',
  'admin.ui.memberLabel': 'Look of the app',
  'admin.ui.memberHint':
    'With nothing chosen, store staff follow their store, and purchasers and admins see the old look.',
  'admin.ui.optionUnset': 'Not chosen',
  'admin.ui.optionNext': 'New look',
  'admin.ui.optionClassic': 'Old look',
  'admin.ui.saved': 'Saved. It shows the next time the app is opened.',
  'admin.store.readOnlyBody':
    "You don't administer this store. Settings are visible but can't be changed from your account.",
  'admin.clone.title': 'Copy people and roles from another store',
  'admin.clone.target': 'Target: {store}',
  'admin.clone.action': 'Copy',
  'admin.clone.noSourceTitle': 'No eligible source',
  'admin.clone.noSourceBody':
    'You need to administer at least one other store to copy from. Ask an admin to add you to one first.',
  'admin.clone.alsoMembers': 'Also assign source members',
  'admin.clone.alsoMembersHint':
    "When on, the source store's members join the target with the roles they hold there, and will see and work in both. Off (default): only the store's default role is copied, no members.",
  'admin.clone.whatTitle': 'What this does',
  'admin.clone.whatBody':
    "Roles themselves (name, level, permissions) are shared across the workspace, so nothing to copy there. This sets the source store's default role for newcomers on {store}. Only with the option above are people and their roles added to {store}; roles at or above your level in {store}, or with permissions you lack, are skipped and counted separately.",
  // 2026-07-30: Operations was the second-largest pocket of untranslated
  // copy. Titles AND their body paragraphs — see the note in
  // scripts/check-untranslated.ts about why the guard only counts titles.
  'ops.activity.emptyTitle': 'No events yet',
  'ops.activity.emptyBody': 'Activity appears once orders or runs move.',
  'ops.history.emptyTitle': 'Nothing submitted yet',
  'ops.history.emptyBody': 'Submitted orders show up here once staff press Submit.',
  'ops.history.contributorBreakdown': 'Contributor breakdown',
  'ops.purge.tabOrders': 'Orders',
  'ops.purge.tabRuns': 'Runs',
  'ops.purge.listLabel': 'What to delete',
  'ops.purge.noSessionsTitle': 'No orders',
  'ops.purge.noSessionsBody': 'Nothing was submitted on {date}.',
  'ops.purge.noRunsTitle': 'No runs',
  'ops.purge.noRunsBody': 'No purchasing runs on {date}.',
  'ops.purge.deleteRunTitle': 'Delete run',
  'ops.purge.cascadeTitle': 'This includes attached orders',
  'ops.purge.cascadeBody':
    "Deleting this run also deletes {n, plural, =1 {its 1 attached order} other {its # attached orders}}. This can't be undone.",
  'ops.audit.allScopes': 'All scopes',
  'ops.audit.inputs': 'inputs',
  'ops.price.howTitle': 'How to read this',
  'ops.price.howBody':
    'Last 30 days of price observations across the workspace. The last column is the change vs 30-day mean — green = cheaper, red = spike. An order is budgeted at the last price paid; the 7-day and 30-day means show where the price has been.',
  'ops.price.emptyTitle': 'No price data yet',
  'ops.price.emptyBody': 'Once your purchaser records the first run, prices land here.',
  'ops.maint.superOnlyTitle': 'Super admin only',
  'ops.maint.superOnlyBody':
    'Maintenance actions can permanently delete data. Only super admins can use this section.',
  'ops.maint.targetedTitle': 'Delete a specific test order or run',
  'ops.maint.targetedBody':
    "Use this when test data and real data exist on the same day. Browse a list, pick the test order or run, see exactly what will be deleted with it, then confirm. Real users' orders are not touched.",
  'ops.maint.resetToday': 'Reset today',
  'ops.maint.resetDateTitle': 'Reset a specific date',
  'ops.maint.resetDateBody': 'Same scope as above, different day. Pick the date below.',
  'ops.maint.preview': 'Preview',
  'ops.maint.wipeTitle': 'Wipe the entire workspace',
  'ops.maint.wipeBody':
    'The button below deletes every event, run, order and notification (including ones not sent yet) this workspace has ever produced — regardless of date. Use only if you need a clean-slate restart.',
  'ops.maint.purgeAllTitle': 'Purge all test data',
  'ops.maint.purgeAllBody':
    'Step 1 shows how many records would be deleted. Step 2 deletes after you type the workspace name to confirm.',
  'ops.maint.previewEverything': 'Preview everything',
  'ops.maint.resetSheetTitle': 'Reset {date}',
  'ops.maint.resetSheetBody': 'Review what will be deleted, then confirm.',
  'ops.maint.confirmPurgeTitle': 'Confirm purge',
  // 2026-07-30: the last and largest pocket of untranslated admin copy.
  // The transfer sheet even carried a comment deferring "its own dedicated
  // i18n pass with all the other admin transfer copy" — this is that pass.
  //
  // Note on the two banners that had inline <em>/<strong>: this i18n layer
  // formats to a plain string, so markup can't ride through a key. Rather
  // than split a sentence into fragments around the tags — which produces
  // bad word order in zh/ru/uz — those became whole sentences without
  // emphasis. A correctly-ordered sentence beats a bolded mistranslation.
  'people.readOnlyStore': 'View only',
  'people.orgLevelEmptyTitle': 'No workspace-level members',
  'people.orgLevelEmptyBody':
    "Admins and super admins who don't belong to any specific store appear here.",
  'people.permsHowTitle': 'How permissions work',
  'people.permsHowBody':
    'A role is a set of permissions. A higher level means more power. You can grant a role to a member only if its level is strictly below your own ({rank}). Built-in roles cannot be deleted, but their name, description and permissions can be edited.',
  'people.rolesHeading': 'Roles',
  'people.rolesEmptyTitle': 'No roles',
  'people.rolesEmptyBody': 'The built-in roles are missing. Tell the platform admin.',
  'people.newRoleTitle': 'New role',
  'people.newRoleHint': 'Custom roles can have any level from 1 to {max}.',
  'people.rolePlaceholderName': 'Shift Lead',
  'people.rolePlaceholderDesc': 'Optional',
  'people.rankField': 'Level ({min}–{max})',
  'people.slugRule': 'Lowercase Latin letters, digits and hyphens, e.g. night-shift.',
  'admin.errors.roleSlugInvalid':
    'Only lowercase Latin letters, digits and hyphens (-), e.g. night-shift.',
  'people.rankInvalid': 'Enter a whole number from {min} to {max}.',
  'people.rankTierLocked':
    "Members hold this role, so its level can't cross {rank}: at {rank} and above a role covers the whole workspace, below it single stores.",
  'people.roleHasKeysYouLack':
    "This role has permissions you don't have yourself, so you can't give it here.",
  'people.roleNameKeysYouLack': '{name} (has permissions you lack)',
  'people.roleKeysYouLackBadge': 'has permissions you lack',
  'people.rolesOfMember': 'Roles',
  'people.revokeRole': 'Revoke',
  'people.revokeRoleAria': 'Revoke {role} from {name}',
  'people.revokeRoleInStoreAria': 'Revoke {role} in {store} from {name}',
  'people.searchNoMatch': 'No one matches "{q}"',
  'people.clearSearch': 'Clear search',
  'admin.errors.tgIdInvalid': 'A Telegram ID is 4–15 digits, not a phone number or @username.',
  'people.deleteRole': 'Delete role',
  'people.confirmDeleteRole': 'Delete role "{name}"?',
  'people.roleChangedElsewhere': 'Someone else just changed this role',
  'people.roleChangedElsewhereBody': 'Saving now replaces their changes with yours.',
  'people.roleLoadLatest': 'Load latest',
  'people.noRole': 'No role',
  'people.orgLevelLabel': 'Workspace-level',
  'people.storeGone': '— store gone —',
  'people.inviteTitle': 'Invite a member',
  'people.inviteHint': 'Pick a method',
  'people.inviteViaTelegram': 'Share via Telegram',
  'people.inviteViaTelegramHint': 'Pick a contact; the link adds them to the right store.',
  'people.inviteNoBot':
    'Invites cannot be sent yet because the Telegram bot is not set up. Tell the platform admin.',
  'people.inviteMessage': 'Join "{org}" on Compass — open this link to accept the invitation:',
  'people.inviteCopyLink': 'Copy invite link',
  'people.inviteCopyLinkHint': 'Paste anywhere outside Telegram.',
  'people.inviteOr': 'or',
  'people.inviteByTgId': 'Add by Telegram ID',
  'people.inviteByTgIdHint': 'Enter a numeric TG ID directly. Use this if you already know it.',
  'people.memberFallback': 'Member',
  'people.editMemberHint': 'Edit name and assign stores',
  'people.transferTooltip': 'Transfer this member to another store',
  'people.transferTitle': 'Transfer between stores',
  'people.transferMoving': 'Move {name}',
  'people.transferAction': 'Transfer',
  'people.transferFrom': 'From',
  'people.transferTo': 'To',
  'people.transferPickStore': 'Choose the store to move them to.',
  'people.transferNoDestTitle': 'No eligible destinations',
  'people.transferNoDestBody':
    "You don't administer any other store. Ask an admin to add you to the destination first.",
  'people.mirrorRoles': 'Copy role assignments',
  'people.mirrorRolesHint':
    'When on (default), every per-store role this member has in {store} is duplicated in the destination so they keep the same role. Turn off to give them no role at the new store — useful when the move also implies a promotion or demotion.',
  'people.transferWhatTitle': 'What this does',
  'people.transferWhatIntro': 'All in one step:',
  'people.transferWhatAdded': '{name} is added to the destination store',
  'people.transferWhatMirrored':
    'their per-store role assignments in the source are recreated in the destination',
  'people.transferWhatNoRoles':
    'No roles in the destination store: after the move they have no permissions there until you grant a role',
  'people.transferWhatRemoved':
    'their assignment, roles and per-store permission settings in {store} are removed',
  'people.transferWhatOutro':
    'Other stores they belong to are untouched. If anything fails, nothing is changed.',
  'people.scopeGlobal': 'Global',
  'people.overridesHowTitle': 'How this works',
  'people.overridesHowGlobal':
    'Each row shows what the role would grant (gray) and lets you override it for this member: "Allow" forces it on, "Deny" forces it off. "Deny" always wins on conflict.',
  'people.overridesHowStore':
    'Overrides on this tab apply only in {store}. Permissions from roles are the same in every store; per-store "Allow" / "Deny" lets you fine-tune what this member can do in this location specifically.',
  'people.toastRoleGranted': 'Role granted',
  'people.toastRoleAlready': 'Role already assigned',
  'people.grantRoleTitle': 'Grant role',
  'people.grantRoleTo': 'to {name}',
  'people.grantGlobally': 'Globally',
  'people.noGrantStoresTitle': 'No stores you can grant in',
  'people.noGrantStoresBody':
    "You don't administer any store yet. Ask an admin to add you to a store first.",
  'people.noGrantableTitle': 'No grantable roles',
  'people.noGrantableGlobal': 'All workspace-level roles are at or above your level ({rank}).',
  'people.noGrantableStore':
    'Your level in the selected stores is {rank} — there is no role below it.',
  // 2026-07-30, final sweep: prose the syntax-anchored guard can't see, plus
  // one title it missed because `&apos;` is ASCII punctuation.
  'people.noPermsAssigned': 'No permissions assigned.',
  'people.nameOverrideHint':
    'The user cannot change their own name after their first sign-in — admins can always change it here.',
  'people.noStoresInOrg': 'No stores yet. Create one in Admin › Stores first.',
  'people.storeScopeHint':
    "Staff can only place orders for, and confirm deliveries to, the stores they're assigned to. Admins always see all stores.",
  'people.globalGrantLockedHint':
    'Only workspace-level admins can grant global (workspace-level) roles. You can still assign per-store roles in the stores you administer.',
  'people.pickScopeFirst': 'Pick a scope above to see available roles.',
  'ops.maint.resetTodayTitle': "Reset today's entire flow",
  'ops.maint.bulkDisabledBody':
    'Reset today, reset a date and wipe everything are switched off in the live app. You can still delete your own single test orders or runs above.',
  'ops.maint.bulkDisabledTitle': 'Workspace-wide purges are off',
  'ops.maint.resetTodayBody':
    'Wipes every order, run, delivery, notification and price-history row dated {date} — regardless of who created it — together with the runs these orders are in and the orders in these runs, even from other dates. Catalog and members untouched. Use only when you are sure no real users have data today.',
  'ops.activity.recentEvents': 'Recent events',
  // ADM-17 (2026-10-31): live-activity rows name the event in words. Keyed by
  // the stored event type; a type missing here is shown raw.
  'ops.event.DraftStarted': 'Order started',
  'ops.event.ItemAdjusted': 'Quantity changed',
  'ops.event.ItemNoteSet': 'Item note changed',
  'ops.event.SessionNoteSet': 'Order note changed',
  'ops.event.SessionExtrasSet': 'Other items changed',
  'ops.event.ExtraStatusSet': 'Other item status changed',
  'ops.event.Submitted': 'Order submitted',
  'ops.event.Claimed': 'Review started',
  'ops.event.ClaimReleased': 'Put back in the review queue',
  'ops.event.Approved': 'Order approved',
  'ops.event.Rejected': 'Order rejected',
  'ops.event.Withdrawn': 'Order withdrawn',
  'ops.event.Unapproved': 'Approval reversed',
  'ops.event.AttachedToRun': 'Order added to a run',
  'ops.event.EjectedFromRun': 'Order removed from a run',
  'ops.event.Archived': 'Order archived',
  'ops.event.RunPlanned': 'Run planned',
  'ops.event.PurchaseStarted': 'Purchasing started',
  'ops.event.ItemPurchased': 'Item bought',
  'ops.event.ItemUnavailable': 'Item marked unavailable',
  'ops.event.DeliveryStarted': 'Delivery started',
  'ops.event.StoreDelivered': 'Delivered to a store',
  'ops.event.StoreItemConfirmed': 'Store checked an item',
  'ops.event.StoreConfirmed': 'Store confirmed receipt',
  'ops.event.RunFinished': 'Run finished',
  'ops.event.RunCancelled': 'Run cancelled',
  'ops.event.RunReopened': 'Run reopened',
  'ops.event.RunDateChanged': 'Run date changed',
  'ops.event.RunRefinalized': 'Run finished again after a correction',
  'ops.event.PurchaseRevised': 'Purchase corrected',
  'ops.event.UnavailableUndone': 'Unavailable mark undone',
  'ops.event.TopUpDismissed': 'Top-up dismissed',
  'ops.event.PurchaseUndone': 'Purchase undone',
  'ops.event.StoreDeliveryUndone': 'Delivery recalled',
  'ops.event.PurchaseStartUndone': 'Purchasing start undone',
  'ops.event.DeliveryStartUndone': 'Delivery start undone',
  'ops.event.SessionsAttachedToRun': 'Orders added to the run',
  'ops.event.SessionEjectedFromRun': 'Order removed from the run',
  'ops.event.PurchaserItemAdded': 'Purchaser added an item',
  'ops.event.RunExpenseAdded': 'Expense added',
  'ops.event.RunExpenseRemoved': 'Expense removed',
  'ops.event.RunClaimed': 'Purchaser took over the run',
  'ops.event.RunClaimReleased': 'Purchaser let go of the run',
  'ops.activity.claimOverride': 'Another reviewer took over the review',
  'ops.activity.claimTimeout': 'Put back automatically after being left idle',
  'ops.activity.system': 'System',
  'ops.debug.toggle': 'Debug console',
  // COREWEB1-18 (2026-11-12): the debug console, in the reader's language.
  'ops.debug.noAccess.title': 'No access to the debug console',
  'ops.debug.noAccess.body': 'It needs the permission to read the system logs.',
  'ops.debug.logId': 'Log ID {value}',
  'ops.debug.views': 'View',
  'ops.debug.view.device': 'This device',
  'ops.debug.view.all': 'All devices',
  'ops.debug.view.status': 'Status',
  'ops.debug.levels': 'Level',
  'ops.debug.level.all': 'All',
  'ops.debug.level.debug': 'Debug',
  'ops.debug.level.info': 'Info',
  'ops.debug.level.warn': 'Warning',
  'ops.debug.level.error': 'Error',
  'ops.debug.device.empty': 'Nothing logged yet',
  'ops.debug.device.emptyBody': 'Use the app and what it does appears here.',
  'ops.debug.all.empty': 'No device has sent logs yet',
  'ops.debug.noMatches': 'Nothing at this level',
  'ops.debug.status.title': 'Service status',
  'ops.debug.status.refresh': 'Updates every 2 seconds',
  'ops.debug.status.state': 'State',
  'ops.debug.status.ok': 'Normal',
  'ops.debug.status.degraded': 'Problems',
  'ops.debug.status.database': 'Database',
  'ops.debug.status.reachable': 'Reachable',
  'ops.debug.status.unreachable': 'Unreachable',
  'ops.debug.status.waiting': 'Messages waiting to send',
  'ops.debug.status.version': 'Version',
  'ops.debug.status.failed': 'Could not read the service status',
  'ops.debug.actions': 'Actions',
  'ops.debug.sendNow': 'Send logs now',
  'ops.debug.copyDevice': "Copy this device's log",
  'ops.debug.copied': 'Copied',
  'ops.debug.reload': 'Reload',
  'ops.debug.signOut': 'Sign out and start again',
  'ops.history.allStores': 'All stores',
  'ops.history.decidedIn': 'decided in {n} min',
  'ops.history.decidedBy': 'by {name}',
  'ops.history.skuCount': '{n, plural, one {# product} other {# products}}',
  'ops.purge.runLabel': 'Run {date} #{n}',
  'ops.purge.deleteSessionTitle': 'Delete order',
  'ops.purge.deleting': 'Deleting…',
  'ops.purge.kind.orders': 'Orders',
  'ops.purge.kind.orderLines': 'Order lines',
  'ops.purge.kind.runs': 'Runs',
  'ops.purge.kind.runLines': 'Run items',
  'ops.purge.kind.runStoreLines': 'Run items per store',
  'ops.purge.kind.expenses': 'Run expenses',
  'ops.purge.kind.stockMovements': 'Stock movements',
  'ops.purge.kind.priceHistory': 'Price records',
  'ops.purge.kind.notifications': 'Notifications',
  'ops.purge.kind.pendingMessages': 'Messages not yet sent',
  'ops.purge.kind.history': 'History records',
  'ops.purge.kind.appLogs': 'App logs',
  'ops.purge.kind.other': 'Other',
  // Review ADM2-34 (2026-11-12): the cleanup screens' own words; they borrowed
  // the purchasing and finance counts and order history's "by {name}".
  'ops.purge.count.orders': '{n, plural, one {# order} other {# orders}}',
  'ops.purge.count.runs': '{n, plural, one {# run} other {# runs}}',
  'ops.purge.purchaser': 'Purchaser: {name}',
  'ops.maint.confirmResetBody': 'Type the date {date} to confirm. This cannot be undone.',
  'ops.maint.confirmResetLabel': 'Date to reset',
  'ops.purge.deleteRows': 'Delete {n, plural, one {# record} other {# records}}',
  'ops.purge.counting': 'Counting…',
  'ops.purge.rowsWouldBeDeleted':
    '{n, plural, one {# record would} other {# records would}} be deleted',
  'ops.price.avg7d': '7-day avg',
  'ops.price.avg30d': '30-day avg',
  'ops.price.observations': '{n, plural, one {# record} other {# records}}',
  'ops.maint.resetting': 'Resetting…',
  'ops.maint.nothingToDelete': 'Nothing to delete',
  'ops.maint.alreadyClean': 'Nothing on {date} — already clean.',
  'ops.maint.rowsFromDate': '{n, plural, one {# record} other {# records}} from {date}',
  'people.memberStatus.suspended': 'Suspended',
  'people.memberStatus.invited': 'Invited',
  'people.revokeRoleConfirm': 'Revoke "{role}" from {name}?',
  'people.revokeRoleInStoreConfirm':
    'Revoke "{role}" in {store} from {name}? They lose what this role allowed in that store.',
  'people.notYourStore': 'You do not administer this store',
  'people.notYourStoreReadOnly': 'You do not administer this store — read-only',
  'people.pickDestinationStore': '— choose a destination store —',
  'people.permissionsTitle': 'Permissions',
  'people.permissionsFor': 'Permissions — {name}',
  'people.perm.fromRoleBadge': 'from role',
  'people.perm.fromRole': 'From role',
  'people.perm.allow': 'Allow',
  'people.perm.deny': 'Deny',
  'people.perm.allowOnlyOwn': 'You can choose "Allow" only for permissions you have here yourself.',
  'people.perm.allowAdminTier': 'Only someone above the admin level can give this permission.',
  'people.perm.roleNeedsOwn':
    'You do not have this permission across the workspace, so it cannot go into a role.',
  'people.grantInStores': 'In specific stores',
  'stores.codeLabel': 'code {code}',
  'stores.paused': 'paused',
  'stores.archived': 'archived',
  'stores.pickSourceStore': '— choose a source store —',
  'ops.maint.nothingToPurge': 'Nothing to purge — workspace is already clean.',
  'admin.store.defaultRoleHint':
    'When set, new members invited into this store with no explicit role pick are auto-granted this role.',
  // 2026-07-30: English plural-suffix constructions and composed toast
  // fragments. `{n === 1 ? '' : 's'}` is untranslatable by construction — ru
  // needs three forms and zh/uz need none — so these became ICU plurals.
  'people.toastRemovedFromStore': 'Removed from store',
  'people.toastRolesRevoked': '{n, plural, =1 {1 role revoked} other {# roles revoked}}',
  'people.toastOverridesDropped':
    '{n, plural, =1 {1 override dropped} other {# overrides dropped}}',
  'people.toastTransferred': 'Transferred',
  'people.toastRolesMirrored': '{n, plural, =1 {1 role mirrored} other {# roles mirrored}}',
  'people.toastFromSideRevoked':
    '{n, plural, one {# role revoked in the source store} other {# roles revoked in the source store}}',
  'people.toastGrantedInStores': 'Role granted in {n, plural, =1 {1 store} other {# stores}}',
  'people.toastAlreadyHad': '({n} already had it)',
  'people.toastAlreadyEverywhere': 'Role was already assigned everywhere selected',
  'people.permissionCount': '{n, plural, =1 {1 permission} other {# permissions}}',
  'people.permissionsHeading': 'Permissions ({n})',
  'people.assigneesHeading': 'Assignees · {n}',
  'people.assigneesGroup': '{scope} ({n})',
  'people.effectiveOverridesLine':
    '{eff} effective · {ov, plural, =1 {1 override} other {# overrides}}',
  'ops.history.contributorCount': '{n, plural, =1 {1 contributor} other {# contributors}}',
  'admin.clone.toastCloned':
    'Copied {n, plural, =1 {1 role assignment} other {# role assignments}}',
  'admin.clone.toastAlreadyExisted': '{n} already existed',
  'admin.clone.toastSkippedRank': '{n} skipped (level too high)',
  'admin.clone.toastDefaultRole': 'Default role copied',
  'admin.clone.toastSkippedPermission': '{n} skipped (permissions you lack)',
  'admin.clone.toastAssigned': '{n, plural, =1 {1 member} other {# members}} assigned',
  // 2026-07-30: role/rank chrome. `+ New <thing>` slipped past the guard's
  // first rule because the line starts with '+', not a letter.
  'people.newRoleButton': 'New role',
  'catalog.category.newButton': 'New category',
  'catalog.supplier.newButton': 'New supplier',
  'people.builtInLocked': 'Level {rank} (built-in, locked)',
  'people.builtInRankBody':
    "A built-in role's level can't be changed. Custom roles let you pick any level.",
  'people.rankOutranksYou': 'at or above your level',
  'people.roleFallback': 'Role',
  'people.rankLine': 'level {rank}',
  'people.roleMetaLine': 'level {rank} · {perms}',
  'people.roleNameWithRank': '{name} (level {rank})',
  'admin.store.noDefaultRole': '— no default (operator picks each invite) —',
  // 2026-07-30: run-status enum had no keys at all (order.status.* did), plus
  // formatRelative and a few Operations meta fragments.
  'run.status.planned': 'Planned',
  'run.status.purchasing': 'Purchasing',
  'run.status.delivering': 'Delivering',
  'run.status.finished': 'Finished',
  'run.status.cancelled': 'Cancelled',
  'run.status.amending': 'Amending',
  'time.justNow': 'just now',
  'time.minutesAgo': '{n}m ago',
  'time.hoursAgo': '{n}h ago',
  'time.daysAgo': '{n}d ago',
  'ops.history.submittedAgo': 'submitted {when}',
  'ops.history.submittedBy': 'submitted {when} by {name}',
  'ops.history.rejectionReason': 'Rejection reason: {reason}',
  'ops.purge.sessionMeta': '{status} · {items} · {date}',
  'ops.purge.runMeta': '{status} · {sessions}',
  'admin.store.sectionAria': 'Store section',
  // 2026-07-30: the crash screen was the LAST English-only surface —
  // and it's the only thing a user sees when the app breaks.
  'boot.crashTitle': 'Something went wrong',
  'boot.crashBody':
    'The error has been reported. Try again, or close and reopen the Mini App. If it keeps happening, copy the error details and send them to your administrator.',
  'boot.tryAgain': 'Try again',
  'boot.resetAndReload': 'Reset session and reload',
  'common.noData': 'No data',
  'common.clear': 'Clear',
  'dock.search.open': 'Search',
  'dock.search.close': 'Close search',
  'common.optional': 'Optional',
  // 2026-10-30: "Label: value" built in code put a half-width colon into
  // Chinese (支付方式: 现金). The punctuation belongs to the language.
  'common.textThenDetail': '{text}, {detail}',
  'common.actionOnItem': '{action}: {item}',
  'common.labelValue': '{label}: {value}',
  'common.amountWithCurrency': '{amount} {currency}',
  'common.empty': 'Empty',
  // M3.34 (2026-05-19): canonical unit strings. SKU.unit stores one of
  // these; UI looks up via `useUnitLabel(unit)`.
  'unit.kg': 'kg',
  'unit.g': 'g',
  'unit.l': 'L',
  'unit.ml': 'mL',
  'unit.pcs': 'pcs',
  'unit.pack': '{n, plural, one {pack} other {packs}}',
  'unit.pair': '{n, plural, one {pair} other {pairs}}',
  'unit.bunch': '{n, plural, one {bunch} other {bunches}}',
  'unit.roll': '{n, plural, one {roll} other {rolls}}',
  'unit.box': '{n, plural, one {box} other {boxes}}',
  'common.error': 'Something went wrong',
  'common.networkError': 'Network error — check your connection',
  'common.offlineNotSaved':
    'No connection — this change was not saved. Try again once you are online.',
  'common.offlineNoData':
    'Offline — this has not been loaded on this phone yet. It loads by itself once you are back online.',
  'common.savingSlow': 'Saving…',
  'common.maybeSaved':
    'No answer came back — this change may or may not have been saved. Refresh to check before changing it again.',
  'common.maybeSavedRetrySafe':
    'No answer came back — this change may already be saved. Saving again is safe: it will not be recorded twice.',
  // M1.20 (2026-05-08): generic rate-limit error returned by the
  // server-side mutation rate limiter when a (user, path) exceeds the
  // 120-per-minute budget. The auth-specific equivalent stays under
  // 'auth.errors.rateLimited' — same wording, different namespace.
  'common.errors.rateLimited': 'Too many requests — please wait a moment and try again.',
  'common.errors.requestInFlight':
    'The previous attempt is still being processed. Try again in a moment.',
  'common.errors.idempotencyKeyReused':
    'This request reused the identifier of an earlier one with different content, so it was not saved. Refresh and try again.',
  'common.errors.internal': 'Something went wrong on our side. Please try again.',
  'common.errors.notFound': 'This address does not exist.',
  // DX-COPY-8 (2026-11-01): the fallback for a write that has no failure
  // sentence of its own — what to do next, not just "something went wrong".
  'common.errors.actionFailed':
    'That did not go through. Try again; if it keeps failing, refresh the page.',
  'common.errors.invalidDecimal': 'Enter a number with at most 3 decimals.',
  'common.errors.invalidPhotoUrl': 'The photo could not be used. Take it again.',
  'common.errors.positiveDecimal': 'Enter a number above 0 with at most 3 decimals.',
  // UX-05 (2026-11-13): the line over a disabled Save that says what is missing.
  'common.hint.fillIn': 'Fill in "{field}".',
  'common.hint.choose': 'Choose "{field}".',
  'common.hint.wholeNumber': '"{field}": enter a whole number from {min} to {max}.',
  'common.errors.invalidDate': 'Not a valid date. Pick it again from the calendar.',
  'order.errors.tooManyExtras': 'An order can have at most 50 other items.',
  'order.errors.invalidExtraName': 'Give the item a name (up to 200 characters).',
  'order.errors.invalidExtraUnit': 'Give a unit (up to 16 characters).',
  'order.errors.invalidExtraQty': 'Enter a quantity above 0, with at most 3 decimals.',
  'order.errors.qtyTooLarge': 'One item can be at most 999,999.999.',
  'order.errors.extraNoteTooLong': 'The note is too long (up to 200 characters).',
  'run.errors.cannotPlan': "You don't have permission to plan runs. Ask an admin for access.",
  'common.errors.controlCharacters':
    'Names cannot contain line breaks, tabs or other hidden characters.',
  'common.errors.validation': 'Invalid input — check the highlighted fields.',

  // ── 3. Settings ────────────────────────────────────────────────
  'settings.language.title': 'Language',
  // M3.45 (2026-05-22): secondary display language
  'settings.secondaryLanguage.title': 'Stall display language',
  'settings.secondaryLanguage.hint':
    "When set, product names show both languages and the per-stall copy uses the stall's language only — useful when you read Chinese but the bazaar stall holders only know Uzbek.",
  'settings.secondaryLanguage.off': 'Off',
  'settings.secondaryLanguage.offHint': 'Single-language display (default)',
  'settings.language.subtitle': 'Pick the language for menus, products, and messages.',
  // Settings hub (M1.6).
  'settings.title': 'Settings',
  'settings.profile.displayName': 'Display name',
  'settings.profile.lockedHint':
    'Once set, only an admin can change your name. Ask them if you need to update it.',
  'settings.profile.username': 'Telegram',
  'settings.account.title': 'Account',
  'settings.about.workspace': 'Workspace',
  'workspace.title': 'Workspace',
  'workspace.current': 'Current',
  'workspace.switched': 'Workspace switched',
  'workspace.switchAction': 'Switch',
  'workspace.create.action': 'Create a new workspace',
  'workspace.create.title': 'Create a workspace',
  'workspace.create.body':
    'Set up a separate workspace with its own stores, members, catalog and reports.',
  'workspace.create.name': 'Workspace name',
  'workspace.create.namePlaceholder': 'e.g. Riverside Restaurant',
  'workspace.create.submit': 'Create workspace',
  'workspace.create.created': 'Workspace created',
  'workspace.create.failed': 'Could not create the workspace. Try again in a moment.',
  'settings.about.role': 'Role',
  'settings.about.roleName.super_admin': 'Super admin',
  'settings.about.roleName.admin': 'Admin',
  'settings.about.roleName.manager': 'Store manager',
  'settings.about.roleName.purchaser': 'Purchaser',
  'settings.about.roleName.cashier': 'Cashier',
  'settings.about.roleName.staff': 'Store staff',
  // ADM-17 (2026-10-31): built-in role descriptions and permissions in the UI
  // language. The database keeps the seeded English; apps/web lib/roleLabels.ts
  // uses these by slug / permission key.
  'role.description.super_admin':
    'Full access, including signing in as others and clearing test data',
  'role.description.admin': 'Workspace-wide settings, without signing in as others',
  'role.description.manager':
    'Approves orders, views reports and manages the staff of their stores',
  'role.description.purchaser': 'Goes to the market and buys',
  'role.description.cashier': 'Records store sales and does the daily close',
  'role.description.staff':
    'Drafts and submits the daily order; confirms receipt; records store sales',
  'permission.order.draft': 'Create or edit own order draft',
  'permission.order.submit': 'Submit own order for review',
  'permission.order.approve': 'Approve or reject submitted orders',
  'permission.order.claim': 'Take an order for review',
  'permission.order.unapprove': 'Reverse an approval (before the run)',
  'permission.run.create': 'Plan a run for own stores',
  'permission.run.create.org': 'Plan a run for the whole workspace',
  'permission.run.purchase': 'Record items as bought or unavailable',
  'permission.run.eject_session': 'Remove an order from a run',
  'permission.run.finish': 'Finish a run',
  'permission.run.amend': 'Correct a finished run',
  'permission.delivery.dispatch': 'Deliver to stores',
  'permission.delivery.confirm': 'Confirm receipt at a store',
  'permission.reports.view': 'View reports',
  'permission.reports.export': 'Export reports',
  'permission.prices.view': 'View price history',
  'permission.prices.alert.configure': 'Set price alerts',
  'permission.inventory.skus.manage': 'Manage products and categories',
  'permission.inventory.suppliers.manage': 'Manage suppliers',
  'permission.inventory.stores.manage': 'Manage stores',
  'permission.inventory.adjust': 'Stocktake and write-offs',
  'permission.dishes.manage': 'Manage dishes and recipes',
  'permission.sales.record': 'Record sales at a store',
  'permission.settlement.record': "Record and review a store's daily close",
  'permission.users.manage': 'Manage members and roles',
  'permission.users.grant_role': 'Grant roles (by level)',
  'permission.users.revoke_role': 'Revoke roles',
  'permission.users.assign_store': 'Assign members to stores',
  'permission.org.settings.manage': 'Manage workspace settings',
  'permission.org.admin': 'Workspace admin: catalog, roles, settings',
  'permission.system.test_data.purge': 'Clear test data',
  'permission.system.logs.view': 'View system logs',
  'permission.system.impersonate': 'Sign in as another user',
  'permission.group.order': 'Orders',
  'permission.group.run': 'Purchasing',
  'permission.group.delivery': 'Delivery & receiving',
  'permission.group.reports': 'Reports',
  'permission.group.prices': 'Prices',
  'permission.group.inventory': 'Catalog & stock',
  'permission.group.dishes': 'Dishes',
  'permission.group.sales': 'Sales',
  'permission.group.settlement': 'Daily close',
  'permission.group.users': 'Members',
  'permission.group.org': 'Workspace',
  'permission.group.system': 'System',
  'settings.about.build': 'Build',
  'common.saved': 'Saved',

  // Store-context picker (header pill)
  'storeSwitcher.title': 'Store context',
  'storeSwitcher.subtitle': 'Pick which store you are working in right now.',
  'storeSwitcher.pickStore': 'Pick a store',
  'storeSwitcher.allOrgStores': 'All stores',
  'storeSwitcher.allOrgHint': 'See activity across every store in the workspace.',
  'storeSwitcher.aria': '{name}, change store',
  'storeSwitcher.pickPrompt.title': 'Pick a store first',
  // 2026-07-30: was "open Settings (gear icon)" — the store chip in the
  // page's sticky bar is now the direct route.
  'storeSwitcher.pickPrompt.body':
    'This page needs one specific store. Tap the store name at the top to choose one.',
  'auth.signIn': 'Sign in',
  'auth.shareThisId': 'Send this Telegram ID to your store manager to get access:',
  'auth.copyTelegramId': 'Telegram ID {id}, tap to copy',
  'auth.telegramIdCopied': 'Copied. Send it to your store manager.',
  'auth.loginTimeout.title': 'Sign-in is taking too long',
  'auth.loginTimeout.body': 'Check your connection, then close and reopen the app.',
  'auth.noAccess.title': "You can't use Compass yet",
  'auth.noAccess.body':
    'We recognized your Telegram account, but you have no role in this workspace yet. Ask an admin to give you one.',
  'shell.noTabs.title': 'Nothing here for you yet',
  'shell.noTabs.body':
    'Your role has no access to ordering, approvals, purchasing or any other section. Ask an admin if you need it.',
  'shell.offline.title': 'You are offline',
  'shell.offline.showDetails': 'What works',
  // P2-02 (2026-12): the second interface, built beside the present one.
  'next.placeholder.title': 'The new look is not ready yet',
  'next.placeholder.body':
    'It is still being built, and there is nothing to do here yet. Go back to the old look to work.',
  'next.backToClassic': 'Back to the old look',
  'shell.pageNotLoaded.title': 'This page has not downloaded yet',
  'shell.pageNotLoaded.body':
    'It needs a connection to open. It loads by itself once you are online, or tap Retry.',
  'shell.offline.body':
    'You are seeing what was last loaded. Orders, purchases and receiving are kept on this phone and sent when you are back online; review, daily close, sales and admin need a connection to save.',
  // COREWEB1-19 (2026-11-12): one sentence, so each language orders it.
  'shell.offline.titleSince': 'You are offline · last updated {time}',
  'shell.skip.mainAction': 'Skip to main action',
  'shell.skip.nav': 'Skip to navigation',
  'approval.offline.needsConnection':
    'Review needs a connection: approvals and rejections are not kept on this phone.',
  'workspace.switchConfirmPending':
    'Switch to {name}? {n, plural, one {# change made here has} other {# changes made here have}} not been sent yet and will be sent when you come back to this workspace. Anything not saved on this page will be lost.',
  'storeSwitcher.switched': 'Now working in {store}',
  'run.alloc.qtyFor': 'Quantity for {store}',
  'run.alloc.priceFor': 'Unit price for {store}',
  'ops.purge.dateLabel': 'Date',
  'boot.copyDetails': 'Copy error details',
  'boot.copyFailed': 'Could not copy. Take a screenshot of this screen and send it to your administrator.',
  'boot.detailsCopied': 'Copied. Send it to your administrator.',
  'shell.offline.noDataBody':
    'Nothing has been loaded on this phone yet; data appears once you are back online. Orders, purchases and receiving are kept on this phone and sent when you are back online; review, daily close, sales and admin need a connection to save.',
  'order.pendingSync': '{n, plural, one {# change} other {# changes}} waiting to send',
  'shell.pageError.title': 'This page ran into a problem',
  'shell.pageError.body': 'Other pages still work. Try again, or switch to another page.',
  'auth.invite.failedStillIn': 'The invite did not work: {reason}. You are still in "{org}".',
  'auth.invite.joined': 'Joined "{org}"',
  'auth.invite.addedToExisting':
    'You were already in "{org}"; the invite\'s stores and roles were added',
  'confirm.storeConfirmedAt': 'Receipt confirmed · {time}',
  'auth.onboarding.title': 'Welcome to Compass',
  'auth.onboarding.body':
    'Colleagues see this name on orders and records. After you save, only an admin can change it.',
  'auth.onboarding.nameLabel': 'Your name',
  'auth.onboarding.namePlaceholder': 'e.g. Alex',
  'auth.onboarding.continue': 'Save name',
  'auth.onboarding.failed': 'Could not save your name. Try again.',
  'auth.noStoreYet.title': 'No store yet',
  'auth.noStoreYet.body':
    'Create a store in Admin › Stores first; ordering, receiving, daily close and sales work per store.',
  'auth.noStoreYet.action': 'Create a store',
  'auth.blocked.signedInAs': 'Signed in as {name}',
  'auth.blocked.signOut': 'Sign out',
  'auth.blocked.close': 'Close',
  'auth.blocked.stillBlocked': 'Still no access. Ask your store manager.',
  'auth.noStore.title': 'No store assigned yet',
  'auth.noStore.body':
    "Your account is ready, but you haven't been added to a store yet. Ask your store manager to add you.",

  // ── 5. Auth errors (server-thrown TRPCError messages) ──────────
  'auth.errors.botTokenMissing':
    'Sign-in through Telegram is not set up yet. Tell the platform admin.',
  'auth.errors.invalidInitData': 'Telegram sign-in could not be verified — please reopen the app.',
  'auth.reopen.title': 'Sign-in has expired',
  'auth.reopen.body':
    'Telegram signs the app in for one day after it is opened. Close it, then open it again from the chat.',
  'auth.reopen.close': 'Close the app',
  'auth.errors.invalidRefresh': 'Your sign-in has expired — please sign in again.',
  'auth.errors.refreshReplayDetected':
    'Suspicious sign-in activity detected — all sessions for this account have been signed out. Please sign in again.',
  'auth.errors.refreshChainSwitched':
    'This account switched to another workspace elsewhere, so this sign-in has ended. Please open the app again.',
  'auth.errors.missingPermission':
    "You don't have permission to do that. Ask an admin if you think this is a mistake.",
  'auth.errors.nameLocked': 'Your name is locked — only an administrator can change it.',
  'auth.errors.noMembership':
    'You have not been added to a store yet. Ask your store manager to invite you in Compass.',
  'auth.errors.membershipSuspended':
    'Your membership in this workspace is suspended. Ask an admin to restore it.',
  // RE-COPY-9 (2026-10-31): development / test sign-in. Only reachable outside
  // production, but the screens follow the UI language like the rest.
  'auth.errors.nonTelegramLoginDisabled': 'Test sign-in outside Telegram is turned off.',
  'auth.errors.nonTelegramProductionDisabled':
    'Test sign-in outside Telegram is not allowed in production.',
  'auth.errors.nonTelegramAllowlistEmpty':
    'The allowlist for test sign-in outside Telegram is empty.',
  'auth.errors.invalidNonTelegramLogin':
    'The Telegram ID or access code is wrong, or this user is not on the allowlist.',
  'auth.errors.devBypassDisabled':
    'Automatic dev sign-in is off, or this is not a development environment.',
  'auth.errors.devLocalhostOnly': 'Dev sign-in works only from localhost or 127.0.0.1.',
  'auth.errors.devDatabaseUnavailable':
    'The local development database is unavailable. Start it, or point the connection at a working local copy.',
  'auth.errors.devBypassNoMember': 'The local database has no active member to sign in as.',
  'auth.errors.devPersonaMissing': 'The chosen test person does not exist or is suspended.',
  'auth.errors.devMockSeedRequired': 'Prepare the local test data first.',
  'dev.browserLogin.title': 'Dev / test browser sign-in',
  'dev.browserLogin.body': 'Only for people on the server allowlist; not available in production.',
  'dev.browserLogin.tgId': 'Telegram user ID',
  'dev.browserLogin.tgIdPlaceholder': 'e.g. {example}',
  'dev.browserLogin.accessCode': 'Access code',
  'dev.browserLogin.accessCodePlaceholder': 'Given by an admin',
  // Review MWA-13 (V11): the access code's show toggle (aria-pressed says whether it shows).
  'dev.browserLogin.showCode': 'Show code',
  'dev.browserLogin.submit': 'Enter the test environment',
  'dev.diag.queryFailed': 'Could not read the sign-in modes: {error}',
  'dev.diag.waiting': 'Waiting for the server to return the sign-in modes.',
  'dev.diag.devOk': 'Dev sign-in available',
  'dev.diag.devUnavailable': 'Dev sign-in unavailable: {reason}',
  'dev.diag.browserOk': 'Browser access-code sign-in available',
  'dev.diag.browserUnavailable': 'Browser access-code sign-in unavailable: {reason}',
  'dev.diag.summary': '{dev}; {browser}; environment {env} / {channel}, local request: {local}.',
  'dev.diag.yes': 'yes',
  'dev.diag.no': 'no',
  'dev.diag.unknownReason': 'unknown reason',
  'dev.persona.title': 'Sign in as a test person',
  'dev.persona.body': "Shown only in local development; signs in with a real member's permissions.",
  'dev.persona.urlHint':
    'Add {param} to the address (e.g. {example}) to sign in as that person directly.',
  'dev.persona.auto': 'Auto',
  'dev.persona.loadFailed': 'Could not load the test people',
  'dev.persona.emptyTitle': 'No one to sign in as',
  'dev.persona.emptyBody':
    'The local database has no active member. Migrate and fill the local database first.',
  'dev.persona.noStores': 'No store assigned',
  'dev.persona.noRoles': 'No role',
  'dev.switchPersona': 'Switch test person',
  'auth.errors.noOrg': 'This workspace is gone — it may have been deleted.',
  'auth.errors.required': 'Sign-in required.',
  'auth.errors.signInFailed':
    'Sign-in did not work. Close the app and open it again from Telegram.',
  'auth.retryInvite': 'Try the invitation again',
  'auth.errors.noInitData': 'Open Compass inside Telegram (from the bot or an invite link).',
  'auth.errors.inviteNotFound':
    'This invitation link is invalid or no longer exists. Ask whoever sent it for a new link.',
  'auth.errors.inviteExpired':
    'This invitation has expired. Ask your store manager for a new link.',
  'auth.errors.inviteUsed':
    'This invitation has already been used. Ask whoever sent it for a new link.',
  'auth.errors.inviteMemberSuspended':
    'Your membership in this workspace is suspended. Ask an admin to restore it.',
  'auth.errors.invalidTimezone': 'That time zone is not valid.',
  'auth.errors.orgSlugTaken': 'That workspace short code is already in use.',
  'auth.errors.platformAdminRequired': 'Only platform administrators can create new workspaces.',

  // ── Admin (M1.6, 2026-05-06) ───────────────────────────────────
  // Admin labels. Every admin screen is translated; catalog-lint fails
  // on English left in another catalog.
  'admin.section.organization': 'Workspace',
  'admin.section.stores': 'Stores',
  'admin.section.permissions': 'Roles & Permissions',
  'admin.section.catalog': 'Catalog',
  'admin.section.operations': 'Operations',
  'admin.section.organizationHint': 'Workspace info, time zone, my language',
  'admin.section.storesHint': 'Open a store to manage its team and settings',
  'admin.section.permissionsHint': 'Built-in roles, levels, permission matrix',
  'admin.section.catalogHint': 'Categories, products, suppliers',
  'admin.section.operationsHint': 'Activity, order history, maintenance',
  'admin.section.platform': 'Platform',
  'admin.section.platformHint': 'Workspaces and subscriptions',
  'subscription.plan': 'Plan',
  'subscription.status': 'Status',
  'subscription.trialEnds': 'Trial ends',
  'subscription.periodEnds': 'Paid period ends',
  'subscription.storesUsage': 'Stores',
  'subscription.membersUsage': 'Members',
  'subscription.unlimited': 'unlimited',
  'subscription.readOnlyTitle': 'Read-only mode',
  'subscription.readOnlyBody':
    'The subscription has ended. Existing data remains available, but new changes are blocked. Ask the platform administrator to renew.',
  'subscription.status.trialing': 'Trial',
  'subscription.status.active': 'Active',
  'subscription.status.past_due': 'Past due',
  'subscription.status.suspended': 'Suspended',
  'subscription.status.canceled': 'Cancelled',
  'subscription.plans.legacy': 'Legacy / Enterprise',
  'subscription.plans.starter': 'Starter',
  'subscription.plans.growth': 'Growth',
  'subscription.plans.pro': 'Professional',
  'subscription.errors.readOnly': 'This workspace is read-only because its subscription has ended.',
  'subscription.errors.storeLimit':
    "This plan's store limit has been reached. Upgrade or ask the platform admin.",
  'subscription.errors.memberLimit':
    "This plan's member limit has been reached. Upgrade or ask the platform admin.",
  'platform.empty': 'No workspaces',
  'platform.usage':
    '{stores, plural, one {# store} other {# stores}} · {members, plural, one {# member} other {# members}}',
  'platform.manage': 'Manage',
  'platform.saved': 'Subscription updated',
  'platform.sheet.title': 'Manage {name}',
  'platform.sheet.description':
    'Assign a plan and subscription dates. Payment is handled separately.',
  'platform.field.plan': 'Plan',
  'platform.field.status': 'Status',
  'platform.field.trialEnds': 'Trial ends',
  'platform.field.periodEnds': 'Paid period ends',
  'platform.field.periodEndsHint': 'Leave blank for no automatic expiry (manual agreement).',
  'platform.field.graceEnds': 'Grace period ends',
  'platform.field.cancelAtPeriodEnd': 'Cancel at period end',
  'platform.field.note': 'Internal note',
  'platform.errors.planNotFound':
    'This plan is gone — it may have just been deleted. Refresh to check.',
  'platform.errors.invalidDate': 'Invalid date.',
  'admin.subsection.categories': 'Categories',
  'admin.subsection.skus': 'Products',
  'admin.subsection.suppliers': 'Suppliers',
  'admin.subsection.activity': 'Live activity',
  'admin.subsection.history': 'Order history',
  'admin.subsection.audit': 'Admin audit',
  'admin.subsection.priceReport': 'Price report',
  // M1.15: finance reconciliation reports — cash vs transfer breakdown
  // for a date range, with three view modes (daily / by supplier /
  // by store). Lives under Admin → Operations, open to `reports.view`
  // or `users.manage` (FINANCE_KEYS in apps/api/src/services/storeScope.ts).
  'admin.subsection.finance': 'Finance',
  'admin.subsection.financeHint': 'Cash vs transfer reconciliation · daily, supplier, store',
  'admin.subsection.maintenance': 'Maintenance',
  'admin.subsection.activityHint': 'Key figures + latest order and run activity',
  'admin.subsection.historyHint': 'Past 30 days of orders + outcomes',
  'admin.subsection.auditHint': 'Catalog edits, role changes, permission overrides',
  'admin.subsection.priceReportHint': 'Daily prices · 7d / 30d averages per product',
  'admin.subsection.maintenanceHint': 'Purge test data (super admin)',
  'admin.subsection.categoriesHint': 'Grouping for products',
  'admin.subsection.skusHint': 'The catalog of items',
  'admin.subsection.suppliersHint': 'Who you buy from',
  'admin.action.cloneRoles': 'Copy people and roles…',
  'admin.action.transfer': 'Transfer…',
  'admin.action.removeFromStore': 'Remove from store',
  'admin.action.removeFromOrg': 'Remove from workspace',
  'admin.action.suspend': 'Suspend',
  'admin.action.reactivate': 'Reactivate',
  'admin.action.grantRole': 'Grant role',
  'admin.action.permissions': 'Permissions',
  'admin.action.manage': 'Manage',
  // M1.11: per-member overflow ⋯ button label. Houses Permissions /
  // Suspend / Reactivate / Remove-store / Remove-org so the inline
  // strip stops wrapping on narrow phones.
  'admin.action.moreActions': 'More actions',
  // M1.9-extra (2026-05-07): the People-section action confirms,
  // ManualInviteSheet field labels + hints, and the "Admin only"
  // empty-state.
  'admin.empty.adminOnly.title': 'Admin only',
  'admin.empty.adminOnly.description':
    'You need permission to manage members to view this page. Ask your store manager for access.',
  'admin.confirm.suspend': 'Suspend {name}? They cannot sign in until you reactivate them.',
  'admin.confirm.removeFromStore':
    'Remove {name} from {store}?\n\nTheir roles and store permissions here are revoked. Their other stores stay as they are.',
  'admin.confirm.removeFromOrg':
    'Remove {name} from this workspace? They lose every store and role here and need a new invitation to come back.',
  'admin.label.thisStore': 'this store',
  'admin.label.loadingRoles': 'Loading roles…',
  'admin.label.loadingStores': 'Loading stores…',
  'admin.field.tgUserId': 'Telegram user ID',
  'admin.field.tgUserIdPlaceholder': 'e.g. 123456789',
  'admin.field.displayName': 'Display name',
  'admin.field.displayNamePlaceholder': 'optional · the user can confirm/change at first sign-in',
  'admin.field.role': 'Role',
  'admin.field.storesSelected': 'Stores ({n} selected)',
  'admin.field.storesPickAtLeastOne': 'Stores * (pick at least one)',
  'admin.invite.byTgId.title': 'Add by Telegram ID',
  'admin.invite.byTgId.description':
    'Adds them right away; their profile fills in the first time they open the Mini App.',
  'admin.invite.byTgId.submit': 'Add this person',
  'admin.invite.link.title': 'Create an invite link',
  'admin.invite.link.description':
    'The person who opens the link joins this workspace with the store and role you choose.',
  'admin.invite.link.hint':
    'The link can be used once, expires in 7 days, and works only inside Telegram.',
  'admin.invite.link.submit': 'Create invite link',
  'admin.invite.link.copyTitle': 'Invite link',
  'admin.invite.pickStore': 'Pick a store',
  'admin.invite.tgIdHint':
    "Don't know their ID? Ask them to open the Mini App: it shows their Telegram ID on screen, and they can send it to you.",
  'admin.invite.clocksIn': 'Clocks in (attendance)',
  'admin.invite.existing.title': '{name} is already a member',
  'admin.invite.existing.titleNoName': 'This person is already a member',
  'admin.invite.existing.body': 'Add {role} at {store}?',
  'admin.invite.existing.bodyOrgWide': 'Add {role} for the whole workspace?',
  'admin.invite.existing.confirm': 'Add',
  'admin.invite.staffNeedStoreHint': 'Staff need an assigned store before they can place orders.',
  'admin.invite.onlyYourStoresHint': 'You can only invite into stores you administer.',
  'admin.invite.adminBypassHint':
    'Admins / super admins can see all stores by default — no assignment needed.',
  'admin.banner.noStoresToInviteInto.title': 'No stores you can invite into',
  'admin.banner.noStoresToInviteInto.body':
    "You don't administer any store yet. Ask an admin to add you to a store first.",
  'admin.label.active': 'active',
  'admin.label.showArchived': 'Show archived',
  // M1.10: cross-language search across catalog + people directories.
  'admin.search.skusPlaceholder': 'Search products (any language or code)…',
  'admin.search.peoplePlaceholder': 'Search by name, Telegram, or role…',
  'admin.search.noMatches.title': 'No matches',
  'admin.search.noMatches.description': 'Try a different word, or clear the filter.',
  'admin.empty.noSkus.title': 'No products',
  'admin.empty.noSkus.description': 'Add the products your stores order regularly.',
  'admin.label.you': 'you',
  'admin.label.noTelegram': 'no Telegram',
  'admin.label.seen': 'seen {date}',
  'admin.label.neverSeen': 'never seen',
  'admin.label.readOnly': 'read-only',
  'admin.label.orgLevel': 'Workspace-level',
  'admin.label.orgLevelHint': 'Admins / super admins not bound to any store',
  'admin.label.builtIn': 'built-in',
  'admin.label.memberCount': '{n, plural, =1 {1 member} other {{n} members}}',
  // Workspace card labels (M1.7, audit HIGH #7).
  'admin.workspace.name': 'Name',
  'admin.workspace.yourRole': 'Your role',
  'admin.workspace.telegram': 'Telegram',
  'auth.errors.sessionStale': 'Your account has changed — please reload.',
  'auth.errors.storeArchived': 'This store has been archived. Pick another store.',
  'auth.errors.storeForbidden':
    'You are not assigned to this store. Pick another store, or ask an admin to add you.',
  'auth.errors.notAssignedToStore':
    'You are not assigned to this store. Pick another store, or ask an admin to add you.',
  'auth.errors.userMissing': 'This account is gone — it may have been deleted. Open the app again.',
  'auth.errors.cannotGrantEqualOrHigher': 'You cannot grant a role at or above your own level.',
  'auth.errors.cannotGrantMissingPermission':
    'This role includes permissions you do not have yourself, so you cannot grant it.',
  'auth.errors.cannotRevokeEqualOrHigher': 'You cannot revoke a role at or above your own level.',
  'auth.errors.cannotGrantSelf': 'You cannot grant yourself a role. Ask an admin above you.',
  'auth.errors.cannotGrantToPeer': 'You can only grant roles to people below your own level.',
  'auth.errors.rateLimited': 'Too many attempts — please wait a minute and try again.',
  'system.errors.logRateLimited': 'Too many messages from this device — wait a moment.',

  // ── 6. Admin errors ────────────────────────────────────────────
  'admin.errors.bindingNotFound': 'This role was already taken away. Refresh to check.',
  'admin.errors.slugTaken': 'That short code is already in use.',
  'admin.errors.codeTaken': 'That code is already in use.',
  'admin.errors.categoryRequired': 'Choose a category.',
  'admin.errors.unitInUse':
    'The unit can no longer be changed: orders, purchases, recipes or stock already count this product in it. For another unit, add a new product.',
  'admin.skus.noCategory': 'No category ({n})',
  'admin.errors.invalidExpiresAt': 'Expiry must be a valid future date and time.',
  'admin.errors.cannotLeaveZeroStores': 'A member must remain assigned to at least one store.',
  'admin.errors.cannotRemoveLastAdmin':
    "You can't remove the workspace's last admin. Make someone else an admin first.",
  'admin.errors.cannotRemoveSelf': 'You cannot remove yourself.',
  'admin.errors.cannotRevokeSelfAdmin': 'You cannot revoke your own admin role.',
  'admin.errors.cannotSuspendSelf': 'You cannot suspend yourself.',
  'admin.errors.categoryNotFound':
    'This category is gone — it may have just been archived. Refresh to check.',
  'admin.errors.inviteNeedsStore': 'A non-admin invite must include at least one store assignment.',
  'admin.errors.inviteCreateFailed': 'Could not create the invitation. Try again.',
  'admin.errors.memberCreateFailed': 'Could not add the member. Refresh the list and try again.',
  'admin.errors.memberNotFound':
    'This member is gone — they may have just been removed. Refresh to check.',
  'admin.errors.orgNotFound': 'This workspace is gone — it may have been deleted.',
  'admin.errors.purgeConfirmMismatch':
    'The confirmation text did not match, so nothing was deleted. Type it exactly as shown.',
  'admin.errors.purgeRequiresSuperAdmin': 'Only a super admin can purge data.',
  'admin.errors.orgAdminMustBeGlobal':
    'Workspace-level roles and permissions can only be granted globally.',
  'admin.errors.roleNotFound':
    'This role is gone — it may have just been deleted. Refresh to check.',
  'admin.errors.roleSlugTaken': 'Another role already uses that short code.',
  'admin.errors.memberInactiveReactivateFirst':
    'This member is suspended. Reactivate them first, then assign stores and roles.',
  'admin.errors.unknownPermission': 'There is no such permission.',
  'admin.errors.builtinRankLocked': "A built-in role's level cannot be changed.",
  'admin.errors.runHasForeignSessions':
    "This run contains other people's orders — it cannot be deleted.",
  'admin.errors.sessionHasForeignAuthors':
    "This order contains other people's entries and cannot be deleted. Only your own test orders can be deleted here.",
  'admin.errors.runActedOnByOthers':
    'Someone else has already handled this run or its orders (took it over, bought, received or reviewed), so it cannot be deleted as test data.',
  'admin.errors.sessionActedOnByOthers':
    'Someone else has already handled this order (reviewed it, took it for review or rejected it), so it cannot be deleted as test data.',
  'admin.errors.bulkPurgeDisabledInProduction':
    'Workspace-wide purges (reset today, reset a date, wipe everything) are switched off in the live app. Deleting a single order or run still works.',
  'admin.errors.purgeGuardWaiverDisabledInProduction':
    "In the live app the check that keeps other people's orders and runs from being deleted cannot be skipped.",
  'admin.errors.purgeHasSettlements':
    'There are daily closes in this range. Daily close history cannot be deleted, so this cannot be purged.',
  'admin.errors.runNotFound': 'This run is gone — it may have just been deleted. Refresh to check.',
  'admin.errors.scopeStoreIdRequired': 'A per-store role must specify which store it applies to.',
  'admin.errors.sessionAttachedToRun': 'This order is locked into a run and cannot be edited.',
  'admin.errors.sessionNotFound':
    'This order is gone — it may have just been deleted. Refresh to check.',
  'admin.errors.skuNotFound':
    'This product is gone — it may have just been archived. Refresh to check.',
  'admin.errors.storeNotFound':
    'This store is gone — it may have just been archived. Refresh to check.',
  'admin.errors.supplierNotFound':
    'This supplier is gone — it may have just been archived. Refresh to check.',
  'admin.errors.userCreateFailed': 'Could not add this person. Try again.',
  'admin.errors.cannotDeleteBuiltinRole':
    "Built-in roles can't be deleted, but you can change their name, description and permissions.",
  'admin.errors.roleHasBindings':
    'This role is still assigned to members — revoke those grants first.',
  'admin.errors.rankTierChangeHasBindings':
    "Members hold this role, so its level can't cross {rank}. Revoke it from them first, or create a new role.",
  'admin.errors.notAdminOfStore':
    "You don't administer this store — only its admin can perform this action.",
  'admin.errors.targetOutranksYou':
    'This person is at or above your own level, so you cannot make this change.',
  'admin.errors.roleOutranksYou':
    'This role is at or above your own level, so you cannot change or delete it.',
  'admin.errors.roleKeyNotHeld':
    'You do not have "{permission}" across the workspace, so it cannot go into a role.',
  'admin.errors.memberNotInSourceStore':
    'They are not in the source store, so they cannot be moved out of it; assign them to the new store instead.',
  'admin.errors.cannotInviteOrgAdminAsStoreAdmin':
    'Only workspace-level admins can invite or grant workspace-level admin roles.',
  'admin.errors.transferSameStore': 'Source and destination must be different stores.',
  'admin.errors.defaultRoleMustBeStoreTier':
    "The default role must be a store-level role (below admin) — admin and super admin can't be a store default.",

  // Admin operator-console toasts (added 2026-05-06).
  // Each verb is a separate key because Russian has gendered endings
  // ("магазин создан" vs "категория создана") that don't compose.
  'admin.action.invite': '+ Invite',
  'admin.empty.members.title': 'No members yet',
  'admin.empty.members.description': 'Tap "+ Invite" above to add the first one.',
  'admin.empty.noMembersInThisStore.title': 'No members in this store',
  'admin.empty.noMembersInThisStore.description': 'Tap Invite to add someone.',
  'admin.toast.memberUpdated': 'Member updated',
  'admin.toast.memberRemoved': 'Member removed',
  'admin.toast.memberAdded': 'Member added',
  'admin.toast.userExists': 'Already in this workspace — the chosen stores and roles were added',
  'admin.toast.roleRevoked': 'Role revoked',
  'admin.toast.roleCreated': 'Role created',
  'admin.toast.roleUpdated': 'Role updated',
  'admin.toast.roleDeleted': 'Role deleted',
  'admin.toast.linkCopied': 'Invite link copied',
  'admin.toast.couldNotCopy': 'Could not copy. Select the text and copy it by hand.',
  'admin.toast.storeCreated': 'Store created',
  'admin.toast.storeUpdated': 'Store updated',
  'admin.toast.storeArchived': 'Store archived',
  'admin.toast.categoryCreated': 'Category created',
  'admin.toast.categoryUpdated': 'Category updated',
  'admin.toast.categoryArchived': 'Category archived',
  'admin.toast.skuCreated': 'Product created',
  'admin.toast.skuUpdated': 'Product updated',
  'admin.toast.skuArchived': 'Product archived',
  'admin.toast.supplierCreated': 'Supplier created',
  'admin.toast.supplierUpdated': 'Supplier updated',
  'admin.toast.supplierArchived': 'Supplier archived',
  'admin.toast.sessionDeleted':
    'Deleted order — {n, plural, one {# record} other {# records}} removed',
  'admin.toast.runDeleted': 'Deleted run — {n, plural, one {# record} other {# records}} removed',
  'admin.toast.dateReset': 'Reset {date}: {n, plural, one {# record} other {# records}} deleted',
  'admin.toast.dataPurged': 'Deleted {n, plural, one {# record} other {# records}}',

  // ── 7. Upload errors ───────────────────────────────────────────
  'upload.errors.notConfigured':
    'Photo upload is not available right now. Save without a photo, or tell an admin.',
  'upload.errors.unsupportedContentType': 'This file type is not allowed.',

  // ── 8. Order page (UI + actions + toasts) ──────────────────────
  // M1.9-fix (2026-05-07): SKU row meta + chip-bar labels were
  // hardcoded English. These appear on every product row of the main
  // staff page.
  'order.categoriesAriaLabel': 'Product categories',
  'order.categories.all': 'All',
  // M1.10 (2026-05-08): cross-language search.
  'order.search.placeholder': 'Search products (any language)…',
  'order.search.noMatches.title': 'No products match',
  'order.search.noMatches.description': 'Try a different word, or clear the filter.',
  'order.totalQty': 'total {qty} {unit}',
  'order.status.draft': 'Draft',
  'order.status.submitted': 'Submitted · awaiting review',
  'order.status.approved': 'Approved',
  'order.status.rejected': 'Rejected — {reason}',
  // Just the title-cased status, no body. Pair with `order.status.rejected`
  // (which contains the reason) when both title and body are needed
  // (e.g. ApprovalPage's reject banner).
  'order.status.rejectedTitle': 'Rejected',
  'order.status.rejectedNoReason': 'No reason given.',
  'order.status.in_run': 'In a run',
  'order.status.archived': 'Archived',
  'order.banner.claimed': 'Under review by {who}',
  'order.banner.claimedAfterHandoff': 'Under review by {who} (took over from {prev})',
  'order.banner.approved.title': 'Approved · waiting for the run',
  'order.banner.approved.body':
    'This order was approved. The purchaser will include it in the next run.',
  'order.banner.inRun.title': 'In progress · purchaser is buying',
  'order.banner.inRun.body':
    "This order is part of an active run. You'll get a notification when delivery arrives.",
  // 2026-07-30: the Order page had no idea M3.32 supports several batches
  // a day — submit one, start another, and the first vanished from view.
  'order.batches.today': '{n, plural, =1 {1 batch today} other {{n} batches today}}',
  'order.batches.batchLabel': 'Batch {n}',
  'order.batches.newBatch': 'Place another order',
  'order.batches.viewing': 'selected',
  'order.batches.extras': '{n, plural, one {# other item} other {# other items}}',
  // Review ORD-20 (2026-11): "7 items + 1 other item"; {items} and {extras}
  // are order.review.itemsCount / approval.itemsCount and order.batches.extras.
  'order.batches.itemsAndExtras': '{items} + {extras}',
  'order.batches.rejectedTitle': 'Batch {n} was rejected',
  'order.batches.open': 'Open',
  'order.batches.backToCurrent': 'Back to the current batch',
  'order.batches.rejectedFinishDraft':
    'Submit or clear the current draft first, then come back to edit or withdraw this batch.',
  'order.receipt.submittedItems': 'Items you submitted',
  'order.withdraw': 'Withdraw',
  'order.editSent.action': 'Add or change items',
  'order.editSent.hint': 'No one has started reviewing it yet. You can change it without withdrawing it.',
  'order.editSent.banner.title': 'Changing a sent order',
  'order.editSent.banner.body':
    'Each change is saved as you make it. Once a reviewer starts on the order, it can no longer be changed here.',
  'order.editSent.done': 'Done',
  'order.editSent.closed': 'A reviewer has started on this order, so it can no longer be changed.',
  'order.editSent.empty': 'A sent order needs at least one item.',
  'order.toast.submitted': 'Order submitted ✓',
  'order.toast.submitFailedNetwork':
    "Order not submitted — no connection. Tap Submit order again once you're online.",
  'order.toast.submitFailed':
    'Could not submit the order. Your draft is kept — tap Submit order again.',
  'order.toast.adjustFailed': "Couldn't save the change. Try again.",
  'order.toast.syncing': 'Still sending — tap Submit order again in a moment.',
  'order.action.submitOrder': 'Submit order',
  'order.action.submitCount': 'Submit order ({n})',
  'order.action.submitting': 'Submitting…',
  'order.review.title': 'Review your order',
  'order.review.view': 'View order',
  // UX-02 (2026-11-13): an empty draft offers the last sent order's lines.
  'order.repeatLast.action': 'Repeat last order',
  'order.repeatLast.hint':
    'Fills in the products and quantities of your last order. You can change them before you submit.',
  'order.review.itemsCount': '{n, plural, one {# item} other {{n} items}}',
  'order.review.empty': 'Nothing selected yet.',
  'order.review.archived': 'No longer sold',
  'order.submitted.was': 'Submitted: {qty} {unit}',
  'order.submitted.added': 'Added in review',
  'order.submitted.removed': 'Removed in review',
  'order.submitted.summary': 'Changed in review. Amounts as submitted are struck through.',
  'order.submitted.showOriginal': 'Order as submitted',
  'order.submitted.extrasOriginal': 'Other items as submitted',
  'order.submitted.changedShort': 'Changed in review',
  'order.submitted.unchanged': 'Same as submitted',
  'order.review.estimatedTotal': 'Estimated total',
  'order.review.estimateHint': '~ at the last price paid · {known} priced · {unknown} unknown',
  'approval.estimateUnpriced': '+ {n} unpriced',

  // ── The order's note (M1.8) ─────────────────────────────────────
  'order.notes.label': 'Note',
  'order.notes.saving': 'Saving…',
  'order.notes.saved': 'Saved ✓',
  'order.notes.badge': 'Note',
  'order.notes.hasNote': 'The store left a note',

  // ── M3.16-C: structured "Other items" (extras) editor ───────────
  'order.extras.label': 'Other items',
  // M3.37 (2026-05-19, Wave2 #5): per-row outcome the purchaser sets
  // by tapping an extras row during the purchasing phase. Default
  // 'pending' for any row without an explicit mark.
  'run.extras.status.pending': 'Not yet bought',
  'run.extras.status.bought': 'Bought',
  'run.extras.status.unavailable': 'Not available',
  'run.label.servesOtherStores': 'Also for stores you do not buy for · read-only',
  'run.extras.status.cycleHint': 'Tap to mark · current: {current}',
  'run.extras.recordPrice': 'Enter price',
  'run.extras.recordExpenseReason': 'Other item from staff order',
  'order.extras.add': '+ Add other item',
  'order.extras.namePlaceholder': 'Item name',
  'order.status.rejectedBy': 'By {who} · {time}',
  'order.catalogEmpty.title': 'No products yet',
  'order.catalogEmpty.description':
    'An admin adds them in {path}. Anything not in the catalog can go under Other items below.',
  'order.review.needsNetwork':
    'Submitting needs a connection. Your changes are saved on this phone.',
  'order.extras.qtyLabel': 'Quantity',
  'order.extras.unitLabel': 'Unit',
  'order.extras.chooseUnit': 'Choose a unit from the list.',
  'order.extras.wholeNumber': 'Use a whole number for this unit.',
  'order.categories.uncategorized': 'Uncategorized',
  'order.batches.backToReceipt': "Back to today's batches",
  'order.extras.rowNumber': 'Other item {n}',
  'order.extras.remove': 'Remove',
  // Review ORD-23 (2026-11): how many orders of the last 30 days had the
  // suggested name; it read "×3", which a screen reader says as "times 3".
  'order.extras.usedCount': '{n, plural, one {used once} other {used # times}}',
  'order.toast.extrasSaveFailed': 'Could not save the other items. Try again.',

  // ── ApprovalPage (the manager-side) ─────────────────────────────
  'approval.empty.title': 'No orders waiting for review',
  'approval.empty.body': 'New orders awaiting review will appear here.',
  'approval.items.empty': 'This order has no items',
  'approval.items.noCatalogItems': 'No catalog products',
  'approval.empty.tab': 'No {tab} orders',
  'approval.tab.pending': 'Pending',
  'approval.tab.approved': 'Approved',
  'approval.tab.rejected': 'Rejected',
  'approval.viewItems': 'View items',
  'approval.tabsAriaLabel': 'Approval status filter',
  'approval.submittedBy': 'submitted by {name}',
  // 2026-07-30 (flow review): back on the card so the approver can
  // triage without expanding every row.
  'approval.itemsCount': '{n, plural, =1 {1 item} other {{n} items}}',
  'approval.contributorsCount': '{n, plural, =1 {1 contributor} other {{n} contributors}}',
  'approval.approve': 'Approve',
  'approval.reject': 'Reject',
  'approval.release': 'Put back',
  'approval.takeOver': 'Take over',
  'approval.confirmTakeover':
    "{who} opened this order but hasn't acted. Review it yourself instead?",
  'approval.unknownReviewer': 'another reviewer',
  'approval.unapprove': 'Reverse approval',
  'approval.undo': 'Undo',
  'common.undo': 'Undo',
  'approval.toast.approved': 'Approved ✓',
  'approval.toast.rejected': 'Rejected',
  'approval.toast.released': 'Put back — others can review it now',
  'approval.toast.tookOver': 'Taken over — you are reviewing it now',
  'approval.toast.unapproved': 'Approval reversed',
  'approval.toast.claimTimedOut':
    'The order you were reviewing ({owner}) went back to the queue after a while without activity.',
  'approval.toast.claimTakenOver': '{who} took over the order you were reviewing ({owner}).',
  'approval.toast.undoTooLate': 'Could not undo: someone else has already acted on this order.',
  'approval.toast.approveFailed': 'Could not approve the order. Try again.',
  'approval.toast.rejectFailed': 'Could not reject the order. Try again.',
  'approval.items.loading': 'Loading items…',
  'approval.items.failed': 'Could not load the items. Refresh to try again.',
  'approval.confirm.reject.title': 'Reject this order?',
  'approval.confirm.reject.body':
    'The submitter will see your reason. They can revise and resubmit.',
  'approval.confirm.reject.reasonLabel': 'Reason (required — the submitter will see it)',
  'approval.rejectPreset.label': 'Common reasons',
  'approval.rejectPreset.duplicate': 'Duplicate order',
  'approval.rejectPreset.wrongQty': 'Wrong quantities',
  'approval.rejectPreset.overBudget': 'Over budget',
  'approval.rejectPreset.notNeeded': 'Not needed today',
  'approval.confirm.unapprove.title': 'Reverse approval?',
  'approval.confirm.unapprove.body':
    'Returns this order to the queue. Only allowed before it is added to a run.',

  // ── 9. Order errors ────────────────────────────────────────────
  'order.errors.alreadyStarted': 'An order for this date already exists.',
  'order.errors.invalidDate': 'Invalid date.',
  'order.errors.skuArchived': 'This product is no longer available.',
  'order.errors.skuMissing':
    'This product is gone — it may have just been archived. Refresh to check.',
  'order.errors.invalidQty': 'Invalid quantity.',
  'order.errors.qtyNegative': 'Quantity cannot be negative.',
  'order.errors.qtyNotMultipleOfStep': 'Quantity must be a multiple of {step}.',
  'order.errors.invalidStep': "This product's order step is set up wrong. Tell an admin.",
  'order.errors.noteTooLong': 'Note is too long (max 500 characters).',
  'order.errors.sessionNoteTooLong': 'Note is too long (max 1000 characters).',
  'order.errors.notOwner': 'You can only edit your own draft.',
  'order.errors.notSubmittable':
    'This order was already submitted. Refresh to see where it is now.',
  'order.errors.cannotSubmit':
    "You don't have permission to submit orders. Ask your store manager for access.",
  'order.errors.cannotDraft':
    "You don't have permission to place orders. Ask your store manager for access.",
  'order.errors.cannotArchive':
    "You don't have permission to archive orders. Ask your store manager for access.",
  'order.errors.cannotEditOthersLine': "You can't edit an item someone else added.",
  'order.errors.emptyOrder': 'Add at least one item before submitting.',
  'order.errors.sentOrderEmpty':
    'A sent order needs at least one item. If nothing is needed any more, withdraw the order.',
  'order.errors.cannotClaim':
    "You don't have permission to review orders. Ask your store manager for access.",
  // M3.37 (2026-05-19, Wave2 #5): MarkExtraStatus guard rails.
  'order.errors.cannotMarkExtra': 'Only purchasers can mark other items.',
  'order.errors.extraStatusOnlyDuringRun': 'Other items can only be marked once purchasing starts.',
  'order.errors.extraIndexOutOfRange':
    'This other item is gone — it may have just been removed. Refresh to check.',
  'order.errors.notClaimable': 'This order is not awaiting review.',
  'order.errors.alreadyClaimed': 'Another reviewer is already reviewing this order.',
  'order.errors.takeOverCooldown': 'This order was just taken over. Try again in a minute.',
  'order.errors.notClaimer':
    'Only the person reviewing this order or another reviewer can put it back.',
  'order.errors.cannotApprove':
    "You don't have permission to review orders. Ask your store manager for access.",
  'order.errors.notApprovable': 'This order is not awaiting review.',
  'order.errors.claimedByOther': 'Another reviewer is currently working on this.',
  'order.errors.notRejectable':
    'This order is no longer waiting for review, so it cannot be rejected. Refresh to see where it is now.',
  'order.errors.rejectReasonRequired': 'Please provide a reason for rejection.',
  'order.errors.notWithdrawable':
    "This order is already being reviewed or bought, so it can't be withdrawn.",
  'order.errors.withdrawDraftOpen':
    'You already have a draft for today. Submit or clear it first, then withdraw this batch.',
  'order.errors.cannotWithdraw':
    "You don't have permission to withdraw orders. Ask your store manager for access.",
  'order.errors.cannotWithdrawWhileClaimed':
    "Someone is reviewing this order, so it can't be withdrawn right now.",
  'order.errors.cannotUnapprove':
    "You don't have permission to reverse approvals. Ask your store manager for access.",
  'order.errors.notUnapprovable': 'This order is not approved.',
  'order.errors.alreadyInRun': 'This order is already in a run. Refresh to see it there.',
  'order.errors.cannotAttach':
    'This order cannot be added to the run because it is no longer approved. Refresh to see its status.',
  'order.errors.cannotEject':
    'This order cannot be taken out of the run: something in it was already bought or marked unavailable, or you lack the permission. Undo those items first.',
  'order.errors.streamMissing': 'Order has not been started.',
  'order.errors.sessionMissing':
    'This order is gone — it may have just been deleted. Refresh to check.',
  'order.errors.archived': 'Order is archived.',
  'order.errors.lockedByStatus':
    'This order is already approved or in a run, so it can no longer be changed.',
  'order.errors.notEditor': 'Only the owner or current reviewer can edit.',
  'order.errors.targetLineNotFound':
    'That item was already removed. Refresh to see the current order.',
  'order.errors.staleSeq':
    'Someone just changed this. Refresh to see the latest, then make your change again.',

  // ── 10. Run page (UI + sheets + toasts) ────────────────────────
  'run.empty.noActive': 'No active run',
  'run.empty.noPlannable': 'No approved orders yet',
  'run.empty.noPlannableBody': 'Once a store manager approves an order, you can plan a run here.',
  'run.empty.nothingToDeliver': 'Nothing to deliver',
  'run.empty.nothingToDeliverBody': 'No items were bought in this run. You can finish it directly.',
  'run.banner.planLockWarning':
    'You can still send orders back to review now. Once purchasing starts, {n, plural, one {this approved order is} other {these # approved orders are}} locked into this run and can no longer go back to review. Individual orders can still be removed.',
  'run.section.items': 'Items',
  'run.section.stores': 'Stores',
  'run.section.readyToPlan': 'Ready to plan',
  'run.label.sessionsCount': '{n, plural, =1 {1 order} other {{n} orders}}',
  'run.label.itemsProgress': '{bought} bought · {na} n/a · {pending} left',
  'run.filter.all': 'All {n}',
  'run.filter.pending': 'To do {n}',
  'run.filter.unavailable': 'N/A {n}',
  'run.filter.ariaLabel': 'Filter items',
  'run.search.itemsPlaceholder': 'Search item or stall…',
  'run.filter.noMatch': 'No matching items',
  'run.label.confirmedFraction': '{done}/{total} confirmed',
  'run.label.itemsCount': '{n, plural, =1 {1 item} other {{n} items}}',
  'run.label.splitsMismatch': 'Splits: {sum} / {target}',
  // M1.9-fix (2026-05-07): delivery store-row stage labels — were
  // hardcoded English on the purchaser's main during-run view.
  'run.deliveryStage.pending': 'Not delivered',
  'run.deliveryStage.dispatchDenied': 'You are not allowed to deliver to this store',
  'run.deliveryStage.delivered': 'Awaiting confirmation',
  'run.deliveryStage.confirmed': 'Confirmed',
  // 2026-07-30: was the hardcoded English "Run view mode" passed
  // straight to aria-label.
  'run.view.ariaLabel': 'Group the run list',
  'run.view.perStore': 'Per store',
  'run.view.perVendor': 'Per stall',
  // Plan-time preview views (M1.5).
  'run.previewView.byStore': 'By store',
  'run.previewView.bySupplier': 'By stall',
  'run.previewView.label': 'Group the list',
  'run.previewSupplier.unassigned': 'Unassigned stall',
  'run.previewSupplier.unassignedHint':
    'These items have no preferred stall. Open the product and pick one to group them automatically.',
  'run.previewStore.copied': 'Copied',
  'run.previewShare.sendList': 'Send',
  'run.previewShare.sendAll': 'Send all',
  'run.previewShare.opened': 'Contact picker opened',
  'run.previewShare.openedWithCopy': 'Contact picker opened; list also copied',
  'run.preview.groupTotal': 'Total',
  'run.preview.priceUnknown': 'Ask price',
  'run.preview.unknownPrices':
    '{n, plural, one {# item without a reference price} other {# items without a reference price}}',
  'run.view.perCategory': 'Per category',
  'run.view.uncategorized': 'Uncategorized',
  'run.preview.estimateTitle': 'Estimate',
  'run.preview.cashAbout': 'Cash about {money}',
  'run.preview.transferAbout': 'Transfer about {money}',
  'run.preview.estimateBasis':
    'An estimate: each product at its last price, paid the way it was last paid. Transport and market fees are not included.',
  'run.preview.noSupplierCount': 'No stall: {n}',
  'run.preview.filterMatch': '{n} of {total} shown',
  // The text a purchaser pastes into a chat (runs/lib/shareText.ts); its
  // punctuation follows the language (RUNWEB2-17).
  'run.share.line': '{name}: {qty}',
  'run.share.heading': '{label}:',
  'run.price.fillIn': 'Enter price',
  'run.offline.needNetworkToDeliver': 'Network needed to start delivery',
  'run.offline.waitForSync':
    'Start delivery after {n, plural, one {# saved change is sent} other {# saved changes are sent}}',
  'run.offline.needNetworkToStart': 'Network needed to start a run',
  'run.toast.runAlreadyOpen': 'A run is already open — opened that one',
  'run.price.daysAgo': '{n}d ago',
  'run.finish.carriedOver': '{n} priced the same as last time',
  'run.finish.carriedOverStale':
    'Of those, {n} from over {days, plural, one {# day} other {# days}} ago',
  'run.purchase.pricingUniform': 'Uniform price / payment',
  'run.purchase.pricingPerStore': 'Per-store price / payment',
  // Manual supplier assignment from preview (M1.6 #1).
  'run.previewSupplier.changeVendor': 'Change stall',
  'run.previewSupplier.tapHint': 'Tap a product to change its stall.',
  'run.extras.tapHint': 'Tap an item to change its mark: Bought, Not available, Not yet bought, in turn.',
  'run.previewSupplier.pickVendorTitle': 'Pick a stall',
  'run.previewSupplier.pickVendorHint':
    "Sets this item's preferred stall. Sticks across runs until you change it again.",
  'run.previewSupplier.clearVendor': '— No preferred stall —',
  'run.previewSupplier.assigned': 'Stall assigned',
  'run.previewSupplier.cleared': 'Stall cleared',
  'run.step.plan': 'Plan',
  'run.step.purchase': 'Purchase',
  'run.step.deliver': 'Deliver',
  'run.step.done': 'Done',
  'run.action.startPurchase': 'Start purchase',
  'run.action.ejectSession': 'Remove from run',
  'run.sessions.stats':
    '{items, plural, one {# product} other {# products}} · {extras, plural, one {# other item} other {# other items}}',
  'run.sessions.statsNoExtras': '{items, plural, one {# product} other {# products}}',
  'run.sessions.unknownSubmitter': 'Unknown submitter',
  'run.eject.reasonPlaceholder': 'Reason (optional)',
  'run.confirm.ejectSession.title': 'Remove the order from {store} / {who}?',
  'run.confirm.ejectSession.body':
    'The quantities still to buy for this order come out of the run, and the order goes back to Approved. If an item in it was already bought or marked unavailable, undo that item first.',
  'run.toast.sessionEjected': 'Order removed — it is back in Approved',
  'run.toast.couldNotEjectSession': 'Could not remove the order. Try again.',
  'run.errors.cannotEjectSession':
    "You don't have permission to remove orders from a run. Ask an admin for access.",
  'run.errors.storeAlreadyConfirmed': 'This store has already confirmed receipt.',
  'run.errors.notVisible':
    'This run was not found or is not available to you. Refresh the list; ask an admin if you need access.',
  'run.errors.priceFormat': 'Price must be above 0, with at most 12 digits and 2 decimals.',
  'run.errors.qtyFormat': 'Quantity must be above 0, with at most 9 digits and 3 decimals.',
  'run.errors.lineTooLarge': 'One item (quantity × price) cannot be more than 1,000,000,000,000.',
  'run.errors.itemServesOtherStores':
    'This item also serves stores you do not buy for; someone who buys for them must change it.',
  'run.errors.runHasOtherStores':
    'This run includes stores you do not buy for; this step needs someone who buys for all of them.',
  'run.errors.expenseServesOtherStores':
    'This expense is split to stores you do not buy for. You can split expenses only to your own stores.',
  'run.pendingSync.row': 'Saved offline — waiting to send',
  'run.pendingSync.short': 'waiting to send',
  'run.topUp.lineOtherStores':
    'Other stores asked for more; the purchaser for all stores handles it',
  'run.extras.recordPriceOtherStore': "That store's purchaser enters the price",
  'run.action.deliverRemaining': '{n, plural, one {# store} other {# stores}} still to deliver',
  'run.action.waitingStoreConfirm': 'Waiting for receipt confirmation: {stores}',
  'run.action.finishBlocked.otherStores': 'Finishing needs someone who buys for all stores',
  'run.action.finishBlocked.noPermission': 'You do not have permission to finish',
  'common.listSeparator': ', ',
  // Review ORD-20 (2026-11): where something is, as "Admin › Catalog".
  'common.navPath': '{parent} › {child}',
  // A name that is not at hand: its list is still loading, or the thing left
  // it (review RUNWEB1-38 and others: the id's first characters showed).
  'common.unknownStore': 'Unknown store',
  'common.unknownProduct': 'Unknown product',
  'common.unknownSupplier': 'Unknown supplier',
  'common.unknownDish': 'Unknown dish',
  'common.unknownCategory': 'Unknown category',
  'common.unknownMember': 'Unknown member',
  'common.unknownStatus': 'Unknown status',
  // Two whole sentences in one message (CONF-18): Chinese puts no space after 。.
  'common.twoSentences': '{first} {second}',
  'offline.action.purchaseItem': 'Record purchase',
  'offline.action.markUnavailable': 'Mark unavailable',
  'offline.action.deliverToStore': 'Confirm delivery',
  'offline.action.addPurchaserItem': 'Add item',
  'offline.action.addExpense': 'Record expense',
  'offline.action.confirmStoreItem': 'Mark receiving status',
  'offline.action.markStoreItemsOk': 'Mark all OK',
  'offline.action.confirmStore': 'Confirm receipt',
  'offline.drop.withReason': '"{action}" was not sent: {reason}. Open it and redo it if needed.',
  'offline.drop.generic':
    '"{action}" was not sent and was dropped. Open the item and redo it if needed.',
  'offline.drop.detail': 'It was: {what}.',
  'offline.held.withAction':
    '"{action}" could not be sent yet. It is kept on this phone and will be tried again.',
  'offline.held.generic':
    'A change saved on this phone could not be sent yet. It is kept and will be tried again.',
  'offline.held.count': '{n, plural, one {# change} other {# changes}} could not be sent',
  'offline.held.discard': 'Discard',
  'offline.held.discardTitle':
    '{n, plural, one {Discard # unsent change?} other {Discard # unsent changes?}}',
  'offline.held.discardBody':
    'They were never sent. After this they are gone from this phone; enter them again if they are still needed.',
  // 2026-12: a change that has waited long says for how long, and what to do.
  'offline.long.minutes': '{n, plural, one {# change} other {# changes}} not sent for {t} min',
  'offline.long.hours': '{n, plural, one {# change} other {# changes}} not sent for {t} h',
  'offline.long.advice':
    'They are kept on this phone. If the internet works in other apps, close the app and open it again.',
  'confirm.final.title': 'Confirm receipt for this store?',
  'confirm.final.part.ok': 'OK: {n}',
  'confirm.final.part.short': 'Short: {n}',
  'confirm.final.part.bad': 'Wrong or damaged: {n}',
  'confirm.final.shortWarning':
    '{n, plural, one {# item is} other {# items are}} short: stock is booked at the quantity received and cannot be changed later.',
  'confirm.final.body': 'Once confirmed, this store can no longer change any item.',
  'confirm.final.submit': 'Confirm receipt',
  'confirm.queued': 'Receipt confirmed offline — waiting to send',
  'run.history.amendAdded': 'Added in a correction: +{qty} {unit} ({store})',
  'run.history.priceAfterReceipt': 'Price changed after receipt: {from} → {to}',
  'run.amend.reopenedGoing': 'Correction opened',
  'run.errors.archiveCascadeFailed':
    'Could not archive the run together with its orders. Nothing was changed — please try again.',
  'run.errors.cannotEjectInStatus':
    'Orders can only be removed while the run is being planned or bought.',
  'run.errors.sessionNotInRun': 'That order is not in this run.',
  'run.errors.cannotEjectLastSession':
    'This is the last order in the run, so it cannot be removed on its own. Cancel the whole run instead.',
  'run.errors.ejectQtyExceedsPlan':
    "This order's quantities are larger than the run's plan, so it cannot be removed. Refresh to see the latest.",
  'run.action.attachSessions': 'Attach to run',
  'run.attach.banner.title':
    '{n, plural, =1 {1 new approved order ready to attach} other {# new approved orders ready to attach}}',
  'run.toast.sessionsAttached': 'Orders attached',
  'run.toast.couldNotAttach': 'Could not add the orders to the run. Refresh and try again.',
  'run.errors.cannotAttachInStatus':
    'Can only attach orders while the run is planned or purchasing.',
  'run.errors.sessionAlreadyInRun': 'That order is already attached to this run.',
  'run.errors.allSessionsAlreadyInRun': 'Every selected order is already in this run.',
  'run.errors.noSessionsToAttach': 'No orders selected to attach.',
  'run.action.remainingItems': '{n} left to handle',
  'run.action.waitingOtherStores': 'The rest are for the purchaser of the other stores',
  'run.action.startDelivery': 'Start delivery',
  'run.action.finish': 'Finish run',
  'run.action.cancelRun': 'Cancel run',
  'run.action.markNa': 'N/A',
  'run.action.editPurchase': 'Edit purchase',
  'run.action.undoPurchase': 'Undo',
  'run.action.unmarkUnavailable': 'Mark available again',
  'run.action.recallDelivery': 'Recall delivery',
  'run.action.undoStartPurchase': 'Back to plan',
  'run.action.undoStartDelivery': 'Back to purchase',
  'run.action.savePurchase': 'Save',
  'run.action.recordPurchase': 'Record purchase',
  'run.action.markUnavailable': 'Mark unavailable',
  'run.action.markUnavailableDesc': "Tell the team why this couldn't be bought.",
  'run.action.unavailableReasonPlaceholder': 'Reason',
  'run.unavailable.presetsHint': 'Tap a reason to mark it right away',
  'run.unavailable.reasonNeeded': 'Tap a reason above, or type one.',
  'run.unavailable.preset.soldOut': 'Sold out',
  'run.unavailable.preset.tooExpensive': 'Too expensive',
  'run.unavailable.preset.poorQuality': 'Poor quality',
  'run.unavailable.preset.stallClosed': 'Stall closed',
  'run.action.actualQty': 'Actual quantity ({unit})',
  'run.action.actualQtyPlain': 'Actual quantity',
  'run.action.unitPriceUzs': 'Unit price ({currency})',
  // M3.41 (2026-05-21): purchaser-initiated mid-run additions.
  'run.action.addItem.button': '+ Add product',
  'run.action.addItem.title': 'Add item mid-run',
  'run.action.addItem.subtitle': 'Record a buy for a product that was not in the original order',
  'run.action.addItem.searchPlaceholder': 'Search products…',
  'run.action.addItem.noMatch': 'No matching product. Items already in this run are hidden.',
  'run.action.addItem.changeSku': 'Change',
  'run.action.addItem.targetStore': 'For which store?',
  'run.action.addItem.crossStoreHint':
    'This item is already in the run for {stores}. Choose Separate price for a different store price; add to the existing item only when it is the same batch and unit price.',
  'run.action.addItem.defaultCrossStoreReason': 'Additional store demand',
  'run.action.addItem.defaultReason': 'Added during the run',
  'run.action.addItem.pickStore': '— Pick a store —',
  'run.action.addItem.totalHint': 'Item total',
  'run.action.addItem.reasonLabel': 'Why was this added?',
  'run.action.addItem.reasonPlaceholder': 'e.g. Chef call-in / Market deal / Stall freebie',
  'run.action.addItem.save': 'Save addition',
  'run.label.addedByPurchaser': 'Added by purchaser mid-run',
  'run.label.orderedQty': 'ordered {qty}',
  'run.label.boughtOverOrder': 'More than ordered',
  'run.confirm.finish.addedCount':
    '{n, plural, one {# item} other {# items}} added beyond the original order',
  'run.toast.itemAdded': 'Item added to the run',
  'run.toast.couldNotAddItem': 'Could not add the product. Try again.',
  'run.errors.alreadyInRun': 'This product is already in the run — use Edit on the existing item.',
  'run.errors.storeNotInRun': 'That store is not part of this run.',
  'run.errors.addReasonRequired': 'Reason is required for purchaser additions.',
  'run.errors.addPickProduct': 'Pick a product.',
  // M3.44 (2026-05-22): off-catalog expenses (porter / taxi / one-off items)
  'run.action.addItem.modeSku': 'Catalog product',
  'run.action.addItem.modeExpense': 'Off-catalog',
  'run.action.addItem.modeLabel': 'What to add',
  'run.action.addExpense.title': 'Add off-catalog item or expense',
  'run.action.addExpense.subtitle':
    'Porter fee · taxi · stall freebie · one-off purchase that is not in the catalog',
  'run.action.addExpense.labelInput': 'What is it?',
  'run.action.addExpense.labelPlaceholder': 'e.g. Porter / Napkins / Taxi back',
  'run.action.addExpense.unitHint': 'Unit (optional)',
  'run.action.addExpense.unitHintPlaceholder': 'e.g. trip / pack / —',
  'run.action.addExpense.targetStores': 'Which stores pay?',
  'run.action.addExpense.splitHint': '{n} selected · auto-split evenly',
  'run.action.addExpense.resplitEvenly': 'Re-split evenly',
  'run.action.addExpense.save': 'Save expense',
  'run.action.removeExpense': 'Remove expense',
  'run.section.expenses': 'Off-catalog items and expenses',
  'run.toast.expenseAdded': 'Expense recorded',
  'run.toast.expenseRemoved': 'Expense removed',
  'run.toast.couldNotAddExpense': 'Could not save the expense. Check the amount and try again.',
  'run.confirm.finish.expenses':
    '{n, plural, one {# off-catalog item or expense} other {# off-catalog items or expenses}} · {total} {currency}',
  'run.confirm.finish.expensesCount':
    '{n, plural, one {# off-catalog item or expense} other {# off-catalog items or expenses}}',
  'run.confirm.finish.receiptIssues':
    '{n, plural, one {# item was} other {# items were}} received with a problem; about {amount} {currency} was not received. Store bills still charge the split quantities.',
  'run.confirm.finish.receiptIssueLine': '{sku} · {store}: received {received}/{qty}',
  'run.confirm.finish.receiptIssuesMore': '…and {n} more',
  'run.confirm.finish.overbought':
    '{n, plural, one {# item was} other {# items were}} bought over the order, about {amount} {currency} more. The extra was not approved by anyone.',
  'run.confirm.finish.overboughtCount':
    '{n, plural, one {# item was} other {# items were}} bought over the order. The extra was not approved by anyone.',
  'run.confirm.finish.overboughtLine': '{sku}: ordered {ordered}, bought {bought}',
  'run.errors.expenseIdTaken':
    'This expense is already recorded on another run. Add it again as a new expense.',
  'run.errors.expenseLabelRequired': 'A description is required.',
  'run.errors.expenseLabelTooLong': 'Description too long (200 max).',
  'run.errors.expenseReasonRequired': 'Reason is required.',
  'run.errors.claimedByOther': 'Another purchaser is handling this run.',
  'run.errors.notClaimable': 'This run is finished or cancelled, so it cannot be taken over.',
  // M3.36 (2026-05-19): "thousands mode" lets purchasers type 147.5
  // instead of 147500 — UZS prices live in the 20-150k range so
  // typing the trailing 000s on every line is busywork. Page-level
  // toggle persists in localStorage; default ON for the UZS launch
  // tenant. Math + persisted values stay in raw UZS — only the
  // input/display is divided.
  'run.action.unitPriceUzsThousands': 'Unit price (×1000 {currency})',
  'run.label.staleRun': '{days}d old',
  'run.label.priceUnitAria': '×1000 (prices in thousands)',
  'run.price.check.title': 'Is this price right?',
  'run.price.check.body': '{name}: last time {last} {currency}, this time {next} {currency}.',
  'run.price.check.bodyFirst':
    '{name}: {next} {currency} a unit. There is no earlier price for this product; check that no zeros slipped in.',
  'run.price.check.confirm': 'Yes, save',
  'run.price.check.fix': 'Change the price',
  'run.action.supplier': 'Supplier',
  'run.action.supplierNone': 'Not specified',
  'run.action.receiptPhoto': 'Receipt photo (optional)',
  'run.action.allocateAcrossStores': 'Allocate across stores',
  'run.action.unitPriceAriaLabel': 'unit price',
  // Review MWA-20 (V11): the visible labels over the run row's two fields.
  'run.action.qtyLabelShort': 'Quantity',
  'run.action.priceLabelShort': 'Price',
  'run.action.savePurchaseAriaLabel': 'Save purchase: {name}',
  'run.confirm.startDelivery.title': 'Start delivery?',
  'run.confirm.startDelivery.body':
    'Marks all items as ready to ship. You can still come back to purchase if no store has been delivered yet.',
  'run.confirm.finish.title': 'Finish this run?',
  'run.confirm.finish.body':
    'Prices, quantities and deliveries are locked. Only a super admin can reopen it for a correction.',
  'run.confirm.finish.counts':
    '{items, plural, one {# item} other {# items}} · {stores, plural, one {# store} other {# stores}}',
  // M1.14: payment-method labels, also the finish sheet's cash and
  // transfer rows when the run mixed both methods.
  'run.label.paymentMethod': 'Payment method',
  'run.label.paymentCash': 'Cash',
  'run.label.paymentTransfer': 'Transfer',
  'run.label.paymentPerStore': 'Per store',
  'run.label.splitPreview': 'Split: {split}',
  'run.action.unmarkUnavailableAriaLabel': 'Mark available again: {name}',
  'run.reason.paymentMethodChanged': 'Payment method corrected on the row',
  'run.confirm.cancel.title': 'Cancel the entire run?',
  'run.confirm.cancel.body':
    'The run will be cancelled. All orders go back to Approved and can be planned again. Recorded purchases are kept but will not be delivered.',
  'run.confirm.recall.title': 'Recall delivery to {store}?',
  'run.confirm.recall.body':
    'Tells the store that this delivery was a mistake. Only allowed before they confirm receipt.',
  'run.confirm.editPurchase.title': 'Edit purchase',
  'run.confirm.editPurchase.body':
    'Update the recorded quantity, price, supplier, photo, or store split. The original record stays in the audit log.',
  'run.confirm.undoPurchase.title': 'Undo this purchase?',
  'run.confirm.undoPurchase.body':
    'Reverts this product back to pending so it can be re-recorded. The original purchase record stays in the audit log. Allowed only if no store has received delivery yet.',
  'run.confirm.undoPurchase.bodyAdded':
    'This item was added during purchasing; undoing removes the row from the run. The original purchase record stays in the audit log. Allowed only if no store has received delivery yet.',
  'run.label.reasonForChange': 'Reason for change (optional)',
  'run.label.itemsTotal': 'Goods total',
  'run.label.reasonPlaceholder': 'e.g. price misread on the receipt',
  'run.toast.runPlanned': 'Run planned',
  'run.toast.purchaseStarted': 'Purchasing started',
  'run.toast.deliveryStarted': 'Delivery started',
  'run.toast.couldNotPlan':
    'Could not plan the run. Refresh to check the approved orders, then try again.',
  'run.toast.purchaseRecorded': 'Purchase recorded',
  'run.toast.purchaseSavedOffline': 'Saved offline — will be sent when back online',
  'run.toast.syncFailed':
    'A change saved on this phone was not sent and was dropped. Open the item and redo it if needed.',
  'run.toast.couldNotSavePurchase':
    'Could not save the purchase. Check the quantity and price, then try again.',
  'run.toast.markedUnavailable': 'Marked unavailable',
  'run.toast.purchaseRevised': 'Purchase updated',
  'run.toast.unmarkedUnavailable': 'Marked available again',
  'run.toast.purchaseUndone': 'Purchase undone — back to pending',
  'run.toast.deliveryRecalled': 'Delivery recalled',
  'run.toast.delivered': 'Marked as delivered',
  'run.toast.runCancelled': 'Run cancelled',
  // Wave2 #15 (M3.40, 2026-05-20): shown when run.cancel completes but
  // one or more sessions failed to eject cleanly. The repair worker
  // sweep picks them up within ~5 min so the operator doesn't need
  // to act — just informational.
  'run.toast.runCancelledWithOrphans':
    'Run cancelled. {n, plural, one {# order} other {# orders}} will return to Approved shortly.',
  'run.toast.startPurchaseUndone': 'Back to plan',
  'run.toast.startDeliveryUndone': 'Back to purchase',
  'run.toast.runFinished': 'Run finished',
  'run.history.title': 'History',
  'run.history.matchedRunsTotal': '{total} (matching runs)',
  'run.history.allStores': 'All stores',
  // M3.9: filter chip toolbar + cancelled-row label dropped — cancelled
  // runs no longer surface in RunPage history. Keys removed:
  //   run.history.cancelled, run.history.filter.{finished,all,cancelled}.
  // Soft-encouraging placeholder for the cancel-run reason field.
  // Optional input — we deliberately don't hard-require because
  // operators sometimes cancel because they fat-fingered, and forcing
  // a reason produces "asdf" noise that pollutes audit.
  'run.cancel.reasonPlaceholder': 'Why are you cancelling? (optional, helps the team learn)',
  'run.history.totalLabel': 'Total spent',
  'run.history.itemSummary': '{bought} bought · {na} unavailable',
  'run.history.storeSummary': '{stores, plural, one {# store} other {# stores}}',
  'run.history.itemsHeading': 'Items',
  'run.history.noDetail': 'There are no details to show for this run',
  'run.history.noStoreItems': 'This store had no products in this run',
  'run.history.storesHeading': 'Per-store breakdown',

  // ── 11. Run errors ─────────────────────────────────────────────
  'run.errors.alreadyPlanned':
    'Someone planned a run at the same moment. Refresh to see it and use that one.',
  'run.errors.cannotCreate': "You don't have permission to plan runs. Ask an admin for access.",
  'run.errors.noSessions': 'Pick at least one approved order.',
  'run.errors.noItems': 'No items to purchase.',
  'run.errors.cannotStartPurchase':
    'This run is no longer being planned, so buying cannot start. Refresh to see where it is now.',
  'run.errors.cannotPurchase':
    "You don't have permission to record purchases. Ask an admin for access.",
  'run.errors.runFrozen':
    'This run is finished or cancelled and cannot be changed. To correct a finished one, ask a super admin to reopen it.',
  'run.errors.cannotAmend': 'Only a super admin can amend a finished run.',
  'run.errors.notReopenable': 'Only a finished run can be reopened for correction.',
  'run.errors.invalidRunDate': 'Enter a valid date.',
  'run.errors.runDateUnchanged': "That is already this run's date.",
  'run.date.label': 'Purchase date',
  'run.date.change': 'Change purchase date',
  'run.date.hint': 'The day this spend is booked under. History groups by it.',
  'run.date.changed': 'Purchase date updated',
  'run.errors.notRefinalizable': 'This run is not in a correction state.',
  'run.errors.reopenReasonRequired': 'A reason is required to reopen the run.',
  'run.action.refinalize': 'Save changes',
  'run.toast.amendSaved': 'Changes saved and totals recalculated',
  'run.confirm.refinalize.title': 'Save changes?',
  'run.confirm.refinalize.body': 'The run will be recalculated from the corrected data.',
  'run.amend.banner': 'Correction mode (super admin)',
  'run.amend.bannerHint':
    'Editing a finished run. Tap "Save changes" at the bottom to recalculate when done.',
  'run.step.amend': 'Correcting',
  'run.amend.entryLabel': 'Amend what was bought',
  'run.amend.reasonPlaceholder': 'Reason for the correction (required)',
  'run.amend.reopenButton': 'Reopen for correction',
  'run.errors.itemNotInRun':
    'This product is not in this run — it may have just been removed. Refresh to check.',
  'run.errors.invalidQty': 'The quantity or price is not a valid number. Enter it again.',
  'run.errors.qtyMustBePositive': 'Quantity must be positive.',
  'run.errors.splitSumMismatch': 'The store split must add up to the actual quantity.',
  'run.errors.unavailableNoteRequired': 'Please describe why the item is unavailable.',
  'run.errors.itemNotPending': 'Only a pending item can be marked unavailable.',
  'run.errors.itemAlreadyPurchased':
    'This item is already recorded as bought — edit the existing record instead.',
  'run.errors.cannotCancelAfterConfirm':
    'A store has already confirmed its delivery — this run can no longer be cancelled.',
  'run.errors.cannotCancelAfterDelivery':
    'Goods have been delivered to a store, so the run cannot be cancelled. Recall the delivery first.',
  'run.errors.noteTooLong': 'Note is too long (max 500 characters).',
  'run.errors.notReadyToDeliver':
    'Delivery cannot start yet: the run is not at the delivery step. Refresh to see where it is.',
  'run.errors.itemsPending': 'Some items are still pending.',
  'run.topUp.title': 'Newly joined orders still need',
  'run.topUp.line': 'bought {bought}, still need {need}',
  'run.topUp.lineUnavailable': 'marked unavailable; a new order wants {need}',
  'run.topUp.buy': 'Buy more',
  'run.topUp.dismiss': "Won't buy",
  'run.topUp.dismissConfirm': 'Not buying the extra {qty}? The store that joined will not get it.',
  'run.topUp.dismissed': 'Noted: the extra will not be bought',
  'run.topUp.reason': 'Buying the extra for a newly joined order',
  'run.topUp.sheetBody':
    'Already bought: {qty}, price {price}. The price below is for this extra quantity only; the earlier purchase keeps its price.',
  'run.prices.title': 'Enter prices',
  'run.prices.hint': 'quantities and splits are fixed',
  'run.prices.lockedHint':
    'The goods have gone out: only price, supplier, payment method and receipt can change.',
  'run.prices.reason': 'Actual price filled in',
  'run.errors.topUpPending':
    "A newly joined order still needs more of an item: buy it, or mark that it won't be bought.",
  'run.errors.notDelivering': 'This run is not out for delivery. Refresh to see where it is now.',
  'run.errors.cannotDispatch':
    "You don't have permission to send out deliveries. Ask an admin for access.",
  'run.errors.cannotConfirm': "You can't confirm receipt. Ask your store manager for access.",
  'run.errors.confirmNoteRequiredOnIssue': 'Please describe the issue.',
  'run.errors.storeNotDelivered':
    'The goods were not delivered yet, or the purchaser recalled this delivery. Check them once they are delivered.',
  'run.errors.cannotFinish': "You don't have permission to finish runs. Ask an admin for access.",
  'run.errors.notFinishable':
    'A run can be finished only once delivery has started. Refresh to see where it is now.',
  'run.errors.storeNotConfirmed': 'A store has not confirmed receipt yet.',
  'run.errors.alreadyFinished': 'Run is already finished.',
  'run.errors.cannotCancel': "You don't have permission to cancel runs. Ask an admin for access.",
  'run.errors.streamMissing': 'This run is gone — it may have just been deleted. Refresh to check.',
  'run.errors.sessionMissing':
    'This order is gone — it may have just been deleted. Refresh to check.',
  'run.errors.sessionNotApproved':
    'This order is not approved yet, so it cannot go into the run. Review it first.',
  'run.errors.staleSeq':
    'Someone just changed this. Refresh to see the latest, then make your change again.',
  'run.errors.notPurchased': 'This item has not been purchased yet.',
  'run.errors.notRevisable': 'This item has not been purchased yet and cannot be edited.',
  'run.errors.cannotReviseAfterDelivery': 'Cannot edit — already delivered to a store.',
  'run.errors.notUnavailable': 'This item is not marked unavailable.',
  'run.errors.alreadyConfirmed': 'Cannot recall — store has already confirmed receipt.',
  'run.errors.notPurchasing': 'Run is not in the purchasing phase.',
  'run.errors.deliveryAlreadyProgressed': 'Cannot undo — a store has already received delivery.',

  // ── 12. Confirm page (delivery acceptance) ──────────────────────
  'confirm.empty.noItems': 'No items for this store',
  'confirm.empty.nothingToConfirm': 'Nothing to receive',
  'confirm.confirmStore': 'Confirm receipt',
  // 2026-07-30 (flow review): receiving used to open with every line
  // pre-ticked "ok" and the confirm button already live. These three carry
  // the gate that replaced that default.
  'confirm.progress': 'Checked {done}/{total}',
  'confirm.markAllOk': 'All OK',
  'confirm.confirmStoreBlocked': '{n} still to check',
  // UX-01 (2026-11-13): the main button while no line is checked yet.
  'confirm.allOkConfirm': 'All OK · Confirm receipt',
  'confirm.confirmingHint': 'Confirming…',
  'confirm.toast.markedOk': 'Marked OK',
  'confirm.toast.allMarkedOk': '{n, plural, one {# item} other {# items}} marked OK',
  'confirm.toast.nothingToMark': 'Everything was already marked',
  'confirm.toast.issueNoted': 'Issue noted',
  'confirm.toast.storeConfirmed': 'Receipt confirmed',
  'confirm.toast.savedOffline': 'Saved offline — will be sent when back online',
  'confirm.issue.markAs': 'Mark as {status}',
  'confirm.issue.markItemAs': '{item}: mark as {status}',
  'confirm.issue.describe': 'Please describe the issue so the purchaser can correct it.',
  'confirm.issue.placeholder': "What's wrong?",
  'confirm.issue.photoOptional': 'Photo (optional)',
  'confirm.issue.photoUploading': 'The photo is still uploading. Save once it is done.',
  'confirm.issue.save': 'Save',
  // M1.9-fix (2026-05-07): the 4 receive-side decision chips. These
  // are the most-tapped UI on the entire page; rendering raw enum
  // values to non-English users was a launch blocker.
  'confirm.status.ariaLabel': 'Receiving status for this item',
  'confirm.status.ok': 'OK',
  'confirm.status.short': 'Short',
  'confirm.status.wrong': 'Wrong item',
  'confirm.status.quality': 'Quality issue',

  // ── 14. Finance reports (M1.15, 2026-05-08) ─────────────────────
  // The "Finance" subsection of Admin → Operations. Date-range
  // scorecard + three view modes over the same dataset (daily, by
  // supplier, by store). Export = clipboard TSV.
  'finance.preset.today': 'Today',
  'finance.preset.yesterday': 'Yesterday',
  'finance.preset.thisMonth': 'This month',
  'finance.preset.lastMonth': 'Last month',
  'finance.preset.custom': 'Custom',
  'finance.range.start': 'Start date',
  'finance.range.end': 'End date',
  'finance.errors.invalidRange':
    'Choose a start and an end date; the start cannot be after the end.',
  'finance.view.daily': 'Daily',
  'finance.view.bySupplier': 'By supplier',
  'finance.view.byStore': 'By store',
  'finance.label.total': 'Total',
  'finance.label.noSupplier': 'no supplier',
  'finance.empty.title': 'No purchases in this range',
  'finance.empty.description': 'Pick a different date range, or record a run first.',
  'finance.export.label': 'Copy as table',
  'finance.export.copied': 'Report copied — paste into a spreadsheet.',
  'finance.export.noClipboard': 'The clipboard is not available, so nothing was copied.',
  // Server error key emitted when a non-admin attempts to query the
  // finance reports.
  'admin.errors.financeRequiresManage':
    'Viewing finance needs the reports permission. Ask your store manager for access.',

  // ── 15. Org financial settings (M1.17) ────────────────
  // Currency + tax rate + price tax-inclusivity. Lives in Admin →
  // Workspace. Foundation columns; reports / domain consumption land
  // in M2.x.
  'admin.workspace.currency': 'Currency',
  'admin.currency.UZS': 'Uzbek som',
  'admin.currency.RUB': 'Russian ruble',
  'admin.currency.KZT': 'Kazakhstani tenge',
  'admin.currency.USD': 'US dollar',
  'admin.workspace.taxRate': 'Tax rate',
  'admin.workspace.timezone': 'Time zone',
  'admin.workspace.myLanguage': 'My language',
  'admin.workspace.taxRateHint': 'Standard VAT %. Set 0 to disable tax tracking.',
  'admin.workspace.pricesIncludeTax': 'Prices include tax',
  'admin.workspace.pricesIncludeTaxOn': 'Gross (price as quoted at the stall)',
  'admin.workspace.pricesIncludeTaxOff': 'Net (tax added on top)',
  'admin.workspace.financeRow': 'Financial settings',
  'admin.workspace.financeRowHint': '{currency} · tax {tax}',
  'admin.workspace.financeSheet.title': 'Financial settings',
  'admin.workspace.financeSheet.description':
    'Workspace-wide defaults — past amounts are never converted.',
  'admin.workspace.financeSheet.warning':
    'Changing currency does not convert past purchases. Set it once per workspace.',
  'admin.errors.taxRateOutOfRange': 'Tax rate must be between 0 and 50.',
  'admin.errors.taxRateFormat': 'Tax rate must be a number from 0 to 50, with at most 2 decimals.',
  'admin.errors.timeZoneUnknown': 'Unknown time zone. Write a name like Asia/Tashkent.',
  'admin.errors.sortIndexInteger': 'Sort order must be a whole number (from -1000000 to 1000000).',

  // ── 15a. Shared admin form labels (M1.21-C, 2026-05-08) ───────
  // The Admin section had ~40 form labels hardcoded in English JSX
  // (`<Field label="Slug *">`, etc.). This block centralises them so
  // the non-EN catalogs can translate once and every form picks up
  // the right copy. A required field's `*` is drawn by Field's `required`
  // (UI-02); `admin.field.storesPickAtLeastOne` titles a group of
  // checkboxes, which cannot be marked required, so it says so itself.
  'admin.field.slug': 'Short code',
  'admin.field.name': 'Name',
  'admin.field.description': 'Description',
  'admin.field.code': 'Code',
  'admin.field.address': 'Address',
  'admin.field.timezone': 'Time zone',
  'admin.store.timezoneWorkspace': 'Same as the workspace ({timezone})',
  'admin.store.timezoneCommon': 'Common time zones',
  'admin.store.timezoneOther': 'Other time zones',
  'admin.field.phone': 'Phone',
  'admin.field.notes': 'Notes',
  'admin.field.tgUsername': 'Telegram username',
  'admin.field.scope': 'Scope',
  'admin.field.stores': 'Stores',
  'admin.field.assignedStores': 'Assigned stores',
  'admin.field.displayNameOverride': 'Display name (admin override)',
  // 2026-10-30: input placeholders that were hard-coded English (12-工程 F8).
  'admin.field.codePlaceholder': 'Optional internal code',
  'admin.field.memberNamePlaceholder': 'Display name',
  'admin.label.counting': 'Counting…',
  'admin.field.sortIndex': 'Sort order',
  'admin.field.unit': 'Unit',
  'admin.field.step': 'Order step',
  'admin.field.category': 'Category',
  'admin.field.defaultRole': 'Default role for new members',
  'admin.field.sourceStore': 'Source store',
  // Per-locale name field used by SKU and category editors. `{locale}`
  // is the native-name display string (Русский, 中文, etc.).
  'admin.field.nameInLocale': 'Name — {locale}',
  // Activity dashboard tiles.
  'admin.tile.members': 'Members',
  'admin.tile.stores': 'Stores',
  'admin.tile.activeSkus': 'Active products',
  'admin.tile.totalRuns': 'Total runs',
  'admin.tile.pendingApprovals': 'Pending approvals',
  'admin.tile.ordersThisWeek': 'Orders / 7 days',
  'admin.aria.back': 'Back',

  // ── 16. Inventory (M2.0a) ──────────────────────────────
  // First step of the ERP shift. Inventory tab under Admin → Stores →
  // [store]. Drives the levels list + stocktake + wastage editor.
  'inventory.empty.title': 'No inventory data yet',
  'inventory.empty.description':
    'Confirm a delivery in this store to start seeing on-hand levels here.',
  'inventory.action.stocktake': 'Stocktake',
  'inventory.action.wastage': 'Wastage',
  'inventory.sheet.stocktake.title': 'Stocktake',
  'inventory.sheet.stocktake.systemSays': 'System on-hand: {qty}',
  'inventory.sheet.stocktake.targetLabel': 'Actual on-hand now',
  'inventory.sheet.stocktake.targetHint':
    'Count the shelf and type the real total. We compute the difference.',
  'inventory.sheet.stocktake.notePlaceholder': 'optional reason for the difference',
  'inventory.sheet.stocktake.diff': 'Difference: {diff}',
  'inventory.sheet.stocktake.noDiff': 'Matches the system record',
  'inventory.sheet.wastage.title': 'Record wastage',
  'inventory.sheet.wastage.qtyLabel': 'Quantity lost',
  'inventory.sheet.wastage.notePlaceholder': 'spoiled / broken / mislabeled / lost',
  'inventory.sheet.wastage.noteHint': 'Required — wastage rows without context are useless later.',
  'inventory.sheet.note': 'Note',
  'inventory.toast.stocktakeSaved': 'Stocktake saved.',
  'inventory.toast.wastageSaved': 'Wastage recorded.',
  'inventory.confirm.wastageNegative':
    'After this wastage the stock would be {after} (negative), so the record was already off. Save anyway? A stocktake afterwards is recommended.',
  'inventory.errors.cannotAdjust':
    'You need permission to adjust stock to do a stocktake or record wastage. Ask your store manager for access.',
  'inventory.sheet.wastage.needQty': 'Enter how much was lost.',
  'inventory.errors.wastageNeedsNote': 'Wastage requires a reason.',

  // ── 17. Dishes / Recipes (M2.0b) ───────────────────────
  // Menu items + BOM. Admin → Catalog → Dishes.
  'admin.subsection.dishes': 'Dishes',
  'admin.subsection.dishesHint': 'Menu items + recipe per dish',
  // ── 17b. Expense Templates (M3.57) ─────────────────────
  // Recurring off-catalog expenses (porter, taxi, parking) the
  // purchaser picks from when adding an expense. A template never
  // becomes an expense by itself (catalog-lint CMP-CAT-3).
  'admin.subsection.expenseTemplates': 'Expense templates',
  'admin.subsection.expenseTemplatesHint': 'Manual shortcuts for daily store expenses',
  'admin.action.newExpenseTemplate': 'New template',
  'admin.expenseTemplates.intro':
    'Templates only prefill an expense on the purchase page or in the daily close. Each real expense still gets its own amount and reason, and on the purchase page its business date, store, and receipt.',
  'admin.expenseTemplates.empty.title': 'No templates yet',
  'admin.expenseTemplates.empty.body':
    'Add common labels like porter fees, taxi, or parking so purchasers can fill daily store expenses faster without auto-creating costs.',
  'admin.expenseTemplates.labelPlaceholder': 'Porter / Taxi / Parking…',
  'admin.expenseTemplates.unitHintPlaceholder': 'trip, pack, lump-sum…',
  'admin.field.label': 'Name',
  'admin.field.unitHint': 'Unit hint',
  'admin.field.defaultQty': 'Default quantity',
  'admin.field.defaultUnitPrice': 'Default unit price',
  'admin.field.defaultPaymentMethod': 'Default payment',
  'admin.sheet.newExpenseTemplate': 'New expense template',
  'admin.sheet.editExpenseTemplate': 'Edit template',
  'admin.toast.expenseTemplateCreated': 'Template added',
  'admin.toast.expenseTemplateUpdated': 'Template updated',
  'admin.toast.expenseTemplateArchived': 'Template archived',
  'admin.errors.expenseTemplateNotFound':
    'This template is gone — it may have just been archived. Refresh to check.',
  'dishes.empty.title': 'No dishes yet',
  'dishes.empty.description':
    'Add menu items here. Recipes link each dish to its ingredient products.',
  'dishes.action.new': 'New dish',
  'dishes.action.addIngredient': '+ Ingredient',
  'dishes.label.noIngredients': 'No recipe yet',
  'dishes.label.noIngredientsHint':
    'Add ingredients so that recording a sale deducts them from stock automatically.',
  'dishes.label.ingredientCount': '{n, plural, one {# ingredient} other {# ingredients}}',
  'dishes.sheet.newTitle': 'New dish',
  'dishes.sheet.editTitle': 'Edit dish',
  'dishes.section.ingredients': 'Recipe',
  'dishes.field.code': 'Code',
  'dishes.field.codeHint': 'Optional kitchen shorthand (e.g. D-12).',
  'dishes.field.unitPrice': 'Price per serving',
  'dishes.field.qtyPlaceholder': 'quantity per serving',
  'dishes.field.pickSku': 'Pick ingredient…',
  'dishes.toast.archived': 'Dish archived',
  'dishes.toast.updated': 'Dish updated',
  'dishes.errors.cannotManage': 'Editing the menu needs a permission an admin can give you.',
  'dishes.readOnly':
    "You can view this dish's recipe; editing the menu needs a permission an admin can give you.",
  'dishes.errors.namesRequired': 'At least one language name is required.',
  'admin.errors.displayNameSharedWithOtherOrg':
    'This person also belongs to another workspace, so only they can change their name.',
  'admin.errors.namesRequired': 'At least one language name is required.',
  'dishes.errors.ingredientQtyMustBePositive': "An ingredient's quantity must be more than 0.",
  'dishes.errors.ingredientSkuNotFound':
    'A product in the recipe is gone — it may have just been archived. Refresh and pick it again.',
  'dishes.errors.notFound': 'This dish is gone — it may have just been archived. Refresh to check.',
  'dishes.errors.incompleteIngredient':
    'An ingredient row has no product or no amount; complete it or remove it.',
  'sales.errors.qtyFormat': 'Servings must be above 0 with at most 2 decimals.',
  'dishes.errors.codeTaken': 'Another dish already uses this code.',
  'dishes.errors.priceTooLarge': 'Price: at most 12 digits and 2 decimals.',
  'dishes.errors.qtyTooLarge': 'Amount: at most 8 digits and 4 decimals.',
  'sales.errors.qtyTooLarge': 'That many servings is too large. Check the number you entered.',
  'sales.errors.occurredInFuture': 'The sale time cannot be in the future.',
  'sales.errors.occurredTooOld': 'Sales can be added up to 90 days back.',
  'inventory.errors.qtyTooLarge': 'That quantity is too large. Check the number you entered.',
  'dishes.errors.changedElsewhere':
    'Someone else just changed this dish. Close and reopen it to see the latest, then edit.',

  // ── 18. Sales (M2.0c) ──────────────────────────────────
  // Sales recording — closes the ERP loop. Admin → Stores →
  // [store] → Sales. Each recorded sale auto-deducts ingredient
  // inventory via the dish's recipe BOM (server-side, same tx).
  'sales.summary.today': 'Today',
  'sales.summary.servings': '{n, plural, one {serving} other {servings}}',
  'sales.form.dishNoRecipe': '{name} (no recipe)',
  'sales.summary.revenue': 'Revenue',
  'sales.form.recordTitle': 'Record sale',
  'sales.form.pickDish': 'Pick dish…',
  'sales.form.qtyLabel': 'Servings',
  'sales.form.recordBtn': 'Record',
  'sales.form.noDishesYet': 'No dishes set up. Add one in Admin › Catalog › Dishes first.',
  'sales.list.title': "Today's sales",
  'sales.list.capReached':
    'The list shows only the latest {n, plural, one {# sale} other {# sales}}; the totals count every sale.',
  'sales.empty.title': 'No sales recorded today',
  'sales.empty.description': 'Tap "Record" above to log the first sale.',
  'sales.toast.recorded': 'Sale recorded — inventory updated.',
  'sales.errors.cannotRecord':
    "You don't have permission to record sales at this store. Ask your store manager for access.",
  'sales.errors.dishNotFound':
    'This dish is gone — it may have just been archived. Refresh to check.',
  'sales.errors.dishArchived': 'This dish is archived. Unarchive it before recording sales.',
  'sales.errors.storeNotFound':
    'This store is gone — it may have just been archived. Refresh to check.',
  'sales.errors.dishHasNoRecipe': 'Set a recipe for this dish before recording sales.',
  'run.action.addItem.storeAlreadyHasSkuShort': '{store} (already added)',
  'run.action.addItem.costModeTitle': 'Same item price handling',
  'run.action.addItem.costModeMerge': 'Add to existing',
  'run.action.addItem.costModeSeparate': 'Separate price',
  'run.action.addItem.storeAlreadyHasSkuHint':
    'This store already has this product, so this save will be recorded as a store-level cost instead of overwriting the original price.',
  'run.action.addItem.separatePriceHint':
    'Record this as an independent cost for the selected store, useful when the same product is bought at a different time, supplier, or price.',
  'run.action.addItem.mergePriceHint':
    'Merge into the existing purchase item and recalculate this product with one shared unit price.',
  'run.action.addExpense.templates': 'Expense template shortcuts',
  'run.action.addExpense.scopeTitle': 'Expense scope',
  'run.action.addExpense.scopeShared': 'Shared expense',
  'run.action.addExpense.scopeStore': 'Store expense',
  'run.action.addExpense.scopeSharedHint': 'Split evenly across every store in this run.',
  'run.action.addExpense.scopeStoreHint': 'Charge the full expense to one selected store.',
  'run.action.addExpense.button': '+ Add expense',
  'run.section.sharedExpenses': 'Shared expenses',
  'run.section.storeExpenses': 'Store expenses',
  'run.history.storePurchases': 'Store purchases that day',
  'run.history.trip': 'Run {n}',
  'run.history.runTitle': '{date} #{n}',
  'run.history.tripCount': '{n, plural, one {# run} other {# runs}}',
  'run.history.tripsHeading': 'Runs',
  'run.history.storeItemsHeading': '{store} purchases that day',
  'run.history.searchPlaceholder': 'Search purchases',
  'run.history.filtersButton': 'Filters',
  'run.history.filters': 'Filters ({n})',
  'run.history.activeFilters': '{n, plural, one {# active filter} other {# active filters}}',
  'run.history.clearAll': 'Clear all',
  'run.history.removeFilter': 'Remove filter: {label}',
  'run.history.filterTitle': 'Filter history',
  'run.history.filterDescription': 'Narrow results by store, date, and payment method.',
  'run.history.resetFilters': 'Reset filters',
  'run.history.applyFilters': 'Apply filters',
  'run.history.storeFilter': 'Store',
  'run.history.dateRange': 'Date range',
  'run.history.lastDays': 'Last {n, plural, one {# day} other {# days}}',
  'run.history.dateFrom': 'From',
  'run.history.dateTo': 'To',
  'run.errors.invalidDateRange': 'Choose an end date on or after the start date.',
  'run.history.paymentFilter': 'Payment method',
  'run.history.payment.all': 'All payments',
  'run.history.payment.cash': 'Cash',
  'run.history.payment.transfer': 'Transfer',
  'run.history.payment.mixed': 'Mixed',
  'run.history.sortLabel': 'Sort',
  'run.history.sort.newest': 'Newest first',
  'run.history.sort.oldest': 'Oldest first',
  'run.history.empty': 'No purchases yet',
  'run.history.noMatches': 'No purchases match these filters.',
  'run.history.previousPage': 'Previous page',
  'run.history.nextPage': 'Next page',

  // ── 19. Daily settlement ─────────────────────────────────────────────
  'settlement.date.label': 'Business date',
  'settlement.date.timezone': 'Store time zone: {timezone}',
  'settlement.group.revenue': 'Revenue',
  'settlement.group.costs': 'Costs & wages',
  'settlement.group.procurement': 'Procurement',
  'settlement.group.cash': 'Cash',
  'settlement.field.onlineRevenue': 'Online / transfer revenue',
  'settlement.field.invoicedCashRevenue': 'Invoiced cash revenue',
  'settlement.field.operatingExpenses': 'Operating expenses',
  'settlement.field.wagesPaid': 'Wages paid',
  'settlement.field.wagesAccrued': 'Wages accrued',
  'settlement.field.nextPurchaseReserve': 'Reserve for next purchase',
  'settlement.field.priorPurchaseAdjustment': 'Previous purchase adjustment',
  'settlement.field.cashOnHand': 'Cash on hand',
  'settlement.field.note': 'Notes',
  'settlement.field.correctionReason': 'Reason for correction',
  'settlement.field.amountHint': 'Enter 0 when there is no amount.',
  'settlement.costs.autoTotalTitle': 'Itemized outflows',
  'settlement.costs.autoTotalHint':
    'Add every operating expense and wage row. Their totals are calculated automatically and kept with this daily close.',
  'settlement.expenses.title': 'Operating expense details',
  'settlement.expenses.total': '{money} total',
  'settlement.expenses.add': '+ Add expense',
  'settlement.expenses.templates': 'Add from a template',
  'settlement.expenses.empty': 'No operating expenses recorded.',
  'settlement.expenses.itemNumber': 'Expense {n}',
  'settlement.expenses.amount': 'Amount',
  'settlement.expenses.reason': 'Reason for expense',
  'settlement.expenses.historicalReason':
    'Historical total only; the original expense reason was not recorded.',
  'settlement.details.historicalReadOnly': 'Historical total is read-only',
  'settlement.details.historicalReadOnlyBody':
    'This daily close predates detailed entries. Its total is preserved and cannot be itemized or edited.',
  'settlement.expenses.remove': 'Remove',
  'settlement.wages.title': 'Wage details',
  'settlement.wages.totals': 'Paid {paid} · Unpaid {unpaid}',
  'settlement.wages.add': '+ Add wage',
  'settlement.wages.empty': 'No wage entries recorded.',
  'settlement.wages.itemNumber': 'Wage {n}',
  'settlement.wages.employee': 'Employee',
  'settlement.wages.chooseEmployee': 'Choose employee',
  'settlement.wages.legacyEmployee':
    'This historical wage has no linked employee. Select a current store employee before changing wage details.',
  'settlement.wages.historicalEmployee': 'Unspecified employee (historical total)',
  'settlement.wages.historicalReason':
    'Historical total only; the employee detail was not recorded.',
  'settlement.wages.pickerTitle': 'Choose store employee',
  'settlement.wages.pickerDescription': 'Only active employees assigned to this store are shown.',
  'settlement.wages.roleFilter': 'Responsibility',
  'settlement.wages.allRoles': 'All responsibilities',
  'settlement.wages.searchEmployees': 'Search employees',
  'settlement.wages.rosterError': "Could not load this store's employees. Refresh to try again.",
  'settlement.wages.rosterEmptyTitle': 'No active employees in this store',
  'settlement.wages.rosterEmptyBody':
    'Add or assign staff to this store in Admin › Stores › Team before recording wages.',
  'settlement.wages.noEmployeeMatch': 'No employee matches this responsibility or search.',
  'settlement.wages.noRole': 'No assigned responsibility',
  'settlement.wages.status': 'Payment status',
  'settlement.wages.status.paid': 'Paid',
  'settlement.wages.status.unpaid': 'Unpaid',
  'settlement.wages.amount': 'Amount',
  'settlement.wages.reason': 'Shift, pay period, or reason',
  'settlement.wages.reasonPlaceholder': 'Optional, e.g. day shift on 5 Nov',
  'settlement.wages.remove': 'Remove',
  'settlement.confirm.discard': 'Discard the daily-close changes you have not saved?',
  'settlement.note.placeholder': 'Optional operational note',
  'settlement.correction.placeholder': 'Why is this day being corrected?',
  'settlement.correction.required': 'Give a correction reason before saving changes.',
  'settlement.editing.title': 'Editing an existing daily close',
  'settlement.editing.body': 'A correction reason is required and is kept in the audit record.',
  'settlement.purchaseAdjustment.help':
    'Use this only to reconcile a prior purchase. A positive amount is still payable; a negative amount is credit or surplus.',
  'settlement.purchaseAdjustment.positive': '+ payable to procurement',
  'settlement.purchaseAdjustment.negative': '− credit or surplus',
  'settlement.summary.title': 'Daily close summary',
  'settlement.summary.totalRevenue': 'Total recorded revenue',
  'settlement.summary.paidOutflows': 'Paid outflows',
  'settlement.summary.futureCommitments': 'Future commitments',
  'settlement.summary.priorPurchaseAdjustment': 'Previous purchase adjustment',
  'settlement.summary.endingCash': 'Ending cash',
  'settlement.compare.yesterday': 'vs yesterday {change}',
  'settlement.compare.lastWeek': 'vs same day last week {change}',
  'settlement.compare.unusual': 'Unusual change',
  'settlement.recent.title': 'Recent daily closes',
  'settlement.recent.empty': 'No daily closes recorded for this store yet.',
  'settlement.recent.version': 'Version {version}',
  'settlement.recent.updatedBy': 'Updated by {name}',
  'settlement.history.title': 'Change history',
  'settlement.history.created': 'First recorded',
  'settlement.history.empty': 'No saved versions to show',
  'settlement.history.changed': 'Changed: {fields}',
  'settlement.history.reason': 'Reason: {reason}',
  'settlement.save.new': 'Save daily close',
  'settlement.save.update': 'Save correction',
  'settlement.save.saving': 'Saving…',
  'settlement.save.noChanges': 'Nothing has changed yet.',
  'settlement.saved': 'Daily close saved',
  'settlement.action.refresh': 'Refresh record',
  'settlement.noEligibleStores.title': 'No store available for daily close',
  'settlement.noEligibleStores.body':
    'You do not have daily-close permission in any assigned store. Ask your store manager to check your store role.',
  'settlement.errors.invalidMoney': 'Enter a valid amount with up to two decimal places.',
  'settlement.errors.fieldsToFix':
    '{n, plural, one {# field needs correcting} other {# fields need correcting}}',
  'settlement.errors.goToFirst': 'Go to it',
  'settlement.errors.invalidDetails': 'Complete every expense and wage entry.',
  'settlement.errors.invalidDetailsBody':
    'Each operating expense needs a positive amount and a reason; each wage entry needs an employee and an amount.',
  'settlement.errors.detailLimit':
    'Each daily close supports at most {count, plural, one {# expense row} other {# expense rows}} and {count, plural, one {# wage row} other {# wage rows}}.',
  'settlement.errors.stores': 'Could not load the stores for daily close. Refresh to try again.',
  'settlement.errors.businessDate':
    "Could not load this store's business date. Refresh to try again.",
  'settlement.errors.save': 'Could not save the daily close. Please try again.',
  'settlement.errors.load': "Could not load this day's close. Refresh to try again.",
  'settlement.errors.totalTooLarge': 'The total is too large. Check the amounts.',
  'settlement.errors.unknownItem':
    'A row was changed elsewhere. Reload the daily close and try again.',
  'settlement.errors.employeeRequired': 'Choose an employee for every wage entry.',
  'settlement.errors.employeeNotInStore':
    'An employee in the wages no longer works at this store. Choose someone else.',
  'settlement.errors.historicalTotalImmutable':
    'This older close only has a total, so it cannot be split into entries.',
  'settlement.errors.totalMismatch': 'The entries do not add up to the total. Check the amounts.',
  'settlement.errors.futureDate': 'You cannot close a day that has not started yet.',
  'settlement.errors.dateMissing': 'Pick a business date.',
  'settlement.draftRestored.title': 'Unsaved close restored',
  'settlement.draftRestored.body':
    'This is what you typed here last time. Check it and save, or discard it.',
  'settlement.draftRestored.discard': 'Discard',
  'settlement.errors.dateTooOld':
    'A new daily close can be at most {days, plural, one {# day} other {# days}} back (existing ones can still be corrected).',
  'settlement.errors.correctionReasonRequired': 'Changing a saved close needs a correction reason.',
  'settlement.errors.versionConflict': 'This daily close was changed elsewhere.',
  'settlement.conflict.keptEdits':
    'Loaded the latest version and kept the amounts and note you changed. Check them, then save.',
  'settlement.conflict.linesLost':
    'Expense and wage lines cannot be carried over to the latest version; you will need to enter them again. Refresh anyway?',
  'settlement.errors.versionConflictBody':
    'Refresh the record to review the latest version before saving your correction.',
  // 2026-10-21 audit decisions CA-03/04/06/11 (run selection, parallel runs,
  // received qty, items/expenses money split).
  'run.money.itemsExpenses': 'Items {items} · expenses {expenses}',
  'run.money.cashTransfer': 'Cash {cash} · transfer {transfer}',
  'confirm.issue.receivedQty': 'Received quantity (of {max} {unit})',
  'confirm.issue.receivedQtyRequired': 'Enter how much actually arrived.',
  'confirm.issue.receivedQtyRange': 'Enter a number from 0 to {max}.',
  'confirm.issue.receivedQtyNotShort':
    '{max} is everything — choose "OK"; for a shortfall enter less than {max}.',
  'confirm.receivedOf': 'received {received} / {qty} {unit}',
  'confirm.line.ordered': 'ordered {qty}',
  'confirm.line.notOrdered': 'not ordered',
  'confirm.receivedPlusAmend':
    'received {received} + added in a correction {added} = {total} / {qty} {unit}',
  'confirm.issue.photoOf': 'Problem photo for {name}',
  'confirm.runPicker.ariaLabel': 'Which delivery to check',
  'confirm.runPicker.option': '#{n} · {date}',
  'confirm.runPicker.optionConfirmed': '#{n} · {date} · confirmed',
  'finance.label.expense': 'Expense',
  'finance.label.expenseNamed': 'Expense: {name}',
  'finance.label.expenses': 'Off-catalog expenses',
  'run.select.title': 'Orders to buy',
  'run.select.meta': '{n} of {total} selected',
  'run.select.today': 'Today',
  'run.select.olderDate': '{days}d old — not included by default',
  'run.select.runDate': 'Book purchase under date',
  'run.select.noneSelected': 'Tick at least one order',
  'run.select.empty': 'No approved orders waiting',
  'run.attach.sheet.title': 'Add orders to this run',
  'run.action.attachSelected': '{n, plural, =1 {Add 1 order} other {Add {n} orders}}',
  'run.switcher.label': 'Open runs',
  'run.switcher.newRun': '+ New run',
  'run.switcher.option': '#{n} · {date} · {step}',
  'run.titleWithIndex': 'Run #{n}',
  'run.errors.runDateInFuture': "The purchase date can't be in the future.",
  'run.errors.receivedQtyRequired': 'Enter how much actually arrived.',
  'run.errors.receivedQtyInvalid': 'Received quantity must be a number (0 or more).',
  'run.errors.receivedQtyExceedsSplit': "Received quantity can't exceed {max}.",
  'run.errors.receivedQtyNotShort':
    '{max} is everything — choose "OK"; for a shortfall enter less than {max}.',
  'run.errors.storeItemsUnchecked': '{n} still to check before the store can be confirmed.',
  // 2026-10-21 audit follow-ups: staff sales tab, sales void, inventory movements,
  // invite list/revoke, offline/stale-order messages.
  'nav.sales': 'Sales',
  'sales.action.void': 'Void',
  'sales.void.title': 'Void sale',
  'sales.void.description': '{dish} — the ingredients go back into stock.',
  'sales.void.reasonLabel': 'Reason',
  'sales.void.reasonPlaceholder': 'e.g. wrong dish, entered twice',
  'sales.void.confirmBtn': 'Void sale',
  'sales.void.voidedLabel': 'Voided: {reason}',
  'sales.toast.voided': 'Sale voided — inventory restored.',
  'sales.errors.saleNotFound':
    'This sale is gone — it may have just been voided. Refresh to check.',
  'dishes.errors.duplicateIngredient':
    'The same product is listed twice in the recipe — merge them into one line.',
  'inventory.action.addStocktake': 'Add stocktake for another product',
  'inventory.sheet.stocktake.skuLabel': 'Product',
  'inventory.sheet.stocktake.pickSku': 'Pick product…',
  'inventory.movements.title': 'Recent movements',
  'inventory.movements.empty': 'No stock movements for this product yet',
  'inventory.reason.delivery_received': 'Delivery received',
  'inventory.reason.stocktake': 'Stocktake',
  'inventory.reason.wastage': 'Wastage',
  'inventory.reason.consumption': 'Sale consumption',
  'inventory.reason.consumption_reversed': 'Sale voided',
  'inventory.reason.transfer_in': 'Transfer in',
  'inventory.reason.transfer_out': 'Transfer out',
  'inventory.reason.adjustment': 'Adjustment',
  'inventory.reason.other': 'Other',
  'auth.errors.inviteRevoked':
    'This invitation link was revoked. Ask your store manager for a new one.',
  'auth.errors.inviteInviterNoLongerAuthorized':
    'This invitation is no longer valid: the person who sent it can no longer add members. Ask your store manager for a new link.',
  'auth.errors.inviteOwnLink':
    'This is your own invitation link. Send it to the person you are inviting.',
  'auth.errors.inviteSenderCannotGrantYou':
    'This invitation cannot give you its roles: the person who sent it is not above you. Ask an admin above you.',
  'admin.errors.inviteNotFound':
    'This invitation is gone — it may have just been revoked. Refresh to check.',
  'admin.errors.inviteNotPending':
    'This invitation was already used or revoked. Create a new one if needed.',
  'admin.toast.inviteRevoked': 'Invite revoked',
  'people.pendingInvitesCount': '{n, plural, one {# pending invite} other {# pending invites}}',
  'people.pendingInviteDefaultRole': 'Store default role',
  'people.pendingInviteRoleDeleted': 'role deleted',
  'people.pendingInviteOrgWide': 'Whole workspace',
  'people.pendingInviteMeta': 'by {name} · expires {date}',
  'people.pendingInviteExpires': 'expires {date}',
  'people.revokeInvite': 'Revoke',
  'people.confirmRevokeInvite':
    'Revoke this invite link? Anyone holding it will no longer be able to join.',
  'order.errors.staleOfflineEdit':
    "This change was made offline on an earlier day, so it was not applied. Check today's order and make the change again if needed.",
  'order.errors.deviceDateAhead':
    "Your phone's date is later than today, so this change was not saved. Set the phone's date and time to automatic, then try again.",
  'order.errors.approveEmpty':
    'This order has no items left and cannot be approved. Reject it instead.',
  'approval.toast.orderChanged':
    'This order changed since you opened it — review the latest version',
  // 2026-10-21 frontend P1 fixes (FE-04 merge hint, FE-05 update prompt, FE-08 audit sentences).
  'app.update.reload': 'Reload',
  'app.update.later': 'Later',
  'run.action.addItem.mergePurchasedHint':
    'Add this store to the existing purchase item. Its price, supplier and receipt stay as recorded; a different price here is kept for this store only.',
  'ops.audit.filterLabel': 'Filter by type',
  // Review ADM2-34: the audit filters' own words (they borrowed the order page's
  // "All", the home tile's "Members" and an expense category's "Other").
  'ops.audit.filter.all': 'All',
  'ops.audit.filter.people': 'Members',
  'ops.audit.filter.other': 'Other',
  'ops.audit.emptyTitle': 'No admin actions yet',
  'ops.audit.emptyBody': 'Catalog edits and role changes will appear here as they happen.',
  'ops.audit.emptyStoreTitle': 'No actions in {store}',
  'ops.audit.emptyStoreBody':
    "Older audit rows have no store and don't appear under a store filter.",
  'ops.audit.emptyFilterTitle': 'No actions of this type',
  'ops.audit.unknown': '(unknown)',
  'ops.audit.change': '{field}: {before} → {after}',
  'ops.audit.field.status': 'Status',
  'ops.audit.s.roleGrant': '{actor} granted {role} to {member}',
  'ops.audit.s.roleRevoke': '{actor} revoked {role} from {member}',
  'ops.audit.s.roleCreate': '{actor} created role {role}',
  'ops.audit.s.roleUpdate': '{actor} edited role {role}',
  'ops.audit.s.roleDelete': '{actor} deleted role {role}',
  'ops.audit.s.permissionAllow': '{actor} allowed {member}: {permission}',
  'ops.audit.s.permissionDeny': '{actor} denied {member}: {permission}',
  'ops.audit.s.permissionRevoke': '{actor} removed an override for {member}: {permission}',
  'ops.audit.s.inviteCreate': '{actor} created an invite link',
  'ops.audit.s.inviteRevoke': '{actor} revoked an invite link',
  'ops.audit.s.inviteByTgId': '{actor} added {member} by Telegram ID',
  'ops.audit.s.memberRemove': '{actor} removed {member}',
  'ops.audit.s.memberSuspend': '{actor} suspended {member}',
  'ops.audit.s.memberReactivate': '{actor} reactivated {member}',
  'ops.audit.s.memberRename': "{actor} changed a member's name to {name}",
  'ops.audit.s.storeAssign': '{actor} assigned {member} to {store}',
  'ops.audit.s.storeUnassign': '{actor} unassigned {member} from {store}',
  'ops.audit.s.storeDetach': '{actor} removed {member} from {store}',
  'ops.audit.s.storeTransfer': '{actor} moved {member} from {from} to {to}',
  'ops.audit.s.storeCreate': '{actor} created store {store}',
  'ops.audit.s.storeUpdate': '{actor} edited store {store}',
  'ops.audit.s.storeArchive': '{actor} archived store {store}',
  'ops.audit.s.uiStoreNext': '{actor} turned on the new look for {store}',
  'ops.audit.s.uiStoreClassic': '{actor} put {store} back on the old look',
  'ops.audit.s.uiMemberNext': '{actor} turned on the new look for {member}',
  'ops.audit.s.uiMemberClassic': '{actor} set the old look for {member}',
  'ops.audit.s.uiMemberUnset': '{actor} cleared the choice of look for {member}',
  'ops.audit.s.uiSelfClassic': '{actor} went back to the old look',
  'ops.audit.s.storeCloneRoles': '{actor} copied roles into {store}',
  'ops.audit.s.catalogCreate': '{actor} created "{name}"',
  'ops.audit.s.catalogImport':
    '{actor} imported {n, plural, one {# product} other {# products}} from another workspace',
  'ops.audit.s.catalogUpdate': '{actor} edited "{name}"',
  'ops.audit.s.catalogArchive': '{actor} archived "{name}"',
  'ops.audit.s.catalogRestore': '{actor} restored "{name}"',
  'ops.audit.s.financeUpdate': '{actor} updated finance settings',
  'ops.audit.s.subscriptionUpdate': 'Subscription updated by {actor}',
  'ops.audit.s.purgeSession': '{actor} deleted the order of {date} at {store} ({member})',
  'ops.audit.s.purgeSessionNoDate': '{actor} deleted an order',
  'ops.audit.s.purgeRun': '{actor} deleted run {date} #{n}',
  'ops.audit.s.purgeRunNoDate': '{actor} deleted a run',
  'ops.audit.s.purgeDate': '{actor} deleted all orders and runs of {date}',
  'ops.audit.s.purgeAll': "{actor} deleted all of the workspace's data",
  'ops.audit.s.generic': '{actor}: {object} · {verb}',
  // Notifications (APR-16 / DLV-5, 2026-10-31): sent in the recipient's language
  // by apps/api services/notify.ts, keyed by the notification template.
  // COREAPI-19 (2026-11-10): the button under every bot notification.
  'notify.openApp': 'Open Compass',
  'notify.order.submitted.title': 'New order to review',
  'notify.order.submitted.body': '{store} submitted an order for your review.',
  'notify.order.reviewWaiting.title': 'Orders waiting for review',
  'notify.order.reviewWaiting.body':
    '{store}: {n, plural, one {# order has} other {# orders have}} been waiting for review for over an hour.',
  'notify.settlement.closeMissing.title': 'Daily close not recorded',
  'notify.settlement.closeMissing.body': '{store} has no daily close for today yet.',
  'notify.order.approved.title': 'Order approved',
  'notify.order.approved.body': 'Your order is approved and queued for the next run.',
  'notify.order.selfApproved.title': 'Order approved by its submitter',
  'notify.order.selfApproved.body':
    '{store}: a manager approved an order they submitted themselves.',
  'notify.order.rejected.title': 'Order rejected',
  'notify.order.rejected.body': 'Your order was rejected; please update and resubmit.',
  'notify.order.unapproved.title': 'Order returned for review',
  'notify.order.unapproved.body': 'A reviewer reopened your order for review.',
  'notify.order.withdrawn.title': 'Order returned to draft',
  'notify.order.withdrawn.body': 'A manager pulled your submitted order back to draft.',
  'notify.order.attachedToRun.title': 'Order added to a run',
  'notify.order.attachedToRun.body': 'Your order is now being purchased.',
  'notify.order.claimTakenOver.title': 'Your review was taken over',
  'notify.order.claimTakenOver.body': 'Another reviewer took over an order you were reviewing.',
  'notify.run.planned.title': 'New run planned',
  'notify.run.planned.body': 'Approved orders were bundled into a run; ready to start buying.',
  'notify.run.storeDelivered.title': 'Delivery arrived',
  'notify.run.storeDelivered.body':
    'Goods have been delivered to {store} — please confirm receipt.',
  'notify.run.storeDeliveryRecalled.title': 'Delivery recalled',
  'notify.run.storeDeliveryRecalled.body':
    'The purchaser recalled this delivery to {store}. Wait until it is delivered again before confirming receipt.',
  'notify.run.storeConfirmedWithIssues.title': 'Delivery received with problems',
  'notify.run.storeConfirmedWithIssues.body':
    '{store} confirmed receipt with {n, plural, one {# problem item} other {# problem items}} — please review.',
  'notify.run.finished.title': 'Run finished',
  'notify.run.finished.body': 'Run complete · items {items} · expenses {expenses} · total {total}.',
  'notify.run.finishedStore.title': 'Run finished',
  'notify.run.finishedStore.body': "Today's run is closed — no further deliveries from it.",
  'notify.run.cancelled.title': 'Run cancelled',
  'notify.run.cancelled.body': 'The run was cancelled. Nothing more will be delivered from it.',
  // 2026-10-31 (D6 / D10 / HIS-15 / R2-HIS-3 / CLS-24 / R2-INT-2).
  'sales.errors.qtyPrecision': 'Servings go in hundredths: at least 0.01, at most 2 decimals.',
  'sales.form.noDishesAskAdmin':
    'No dishes yet, so sales cannot be recorded. Ask an admin to add them in Admin › Catalog › Dishes.',
  'sales.form.noRecipeYet':
    'None of the dishes has a recipe yet. Give a dish its recipe in Admin › Catalog › Dishes to record its sales.',
  'sales.form.noRecipeAskAdmin':
    'None of the dishes has a recipe yet, so no sale can be recorded. Ask an admin to set the recipes in Admin › Catalog › Dishes.',
  'finance.tsv.title': 'Finance report {start} → {end}',
  'finance.tsv.date': 'Date',
  'finance.tsv.run': 'Run',
  'finance.tsv.item': 'Item',
  'finance.tsv.store': 'Store',
  'finance.tsv.supplier': 'Supplier',
  'finance.tsv.method': 'Payment',
  'finance.tsv.qty': 'Quantity',
  'finance.tsv.unit': 'Unit',
  'finance.tsv.unitPrice': 'Unit price',
  'finance.tsv.total': 'Amount',
  'finance.count.lines': '{n, plural, one {# item} other {# items}}',
  'finance.count.runs': '{n, plural, one {# run} other {# runs}}',
  'run.history.tripRange': '{from}–{to} of {total}',
  'settlement.confirm.allZero': 'Every amount is 0. Save this day as closed with no money at all?',
  'nav.badge.count': '{label}, waiting: {n}',
  'nav.badge.due': '{label}, not done today',
  'confirm.wait.recalled.title': 'The purchaser recalled this delivery',
  'confirm.wait.recalled.body': 'Check the goods once they are delivered again.',
  'confirm.wait.onTheWay.title': 'Goods on the way',
  'confirm.wait.onTheWay.body':
    'When the purchaser delivers to your store, the list to check appears here.',
  'confirm.wait.buying.title': 'The purchaser is buying',
  'confirm.wait.buying.body':
    'Your order is in a run. Once it is bought and delivered, the list to check appears here.',
  'confirm.wait.nothing.body': 'No run is bringing goods to your store right now.',
  'confirm.unbought.title': 'Not bought',
  'confirm.unbought.allTitle': 'Nothing your store ordered was bought',
  'confirm.unbought.hint':
    'The purchaser could not buy these. They will not arrive; there is nothing to check.',
  'confirm.unbought.ordered': 'ordered {qty} {unit}',
  'confirm.unbought.reason': 'Purchaser: {reason}',
  'confirm.issue.noteLabel': 'What is wrong (required)',
  'confirm.issue.noteOptional': 'What is wrong (optional)',
  'confirm.issue.noteRequired': 'Write what is wrong to save.',
  'confirm.issue.receivedQtyNotNumber': 'Enter a number, such as 2 or 1.5.',
  'confirm.issue.receivedQtyTooPrecise': 'At most 3 decimal places.',
  'common.gotIt': 'Got it',
  'order.banner.delivered.title': 'Delivered — please check the goods',
  'order.banner.delivered.action': 'Check goods',
  'order.banner.onTheWay.title': 'Bought · on the way to your store',
  'order.banner.recalled.title':
    'The purchaser recalled the delivery · wait until it is delivered again',
  'order.banner.checked.title': 'Goods checked',
  'run.history.supplier': 'From {name}',
  'run.history.orderedQty': 'ordered {qty}',
  'run.history.notOrdered': 'not ordered',
  'run.history.receiptOf': 'Receipt photo: {item}',
  'run.history.expensesHeading': 'Expenses',
  'run.history.noStoreExpenses': 'No expenses for this store on this run',
  'run.history.correctionsHeading': 'Corrections',
  'run.history.receivingIssues': 'Problems on receipt: {n, plural, one {# line} other {# lines}}',
  'finance.range.presets': 'Period',
  'run.previewShare.copiedPaste': 'Copied — paste it to the stall owner',
  'run.delivery.deliver': 'Delivered',
  'run.delivery.deliverTo': 'Mark delivered to {store}',
  'run.delivery.recall': 'Recall',
  'run.delivery.recallFrom': 'Recall the delivery to {store}',
  'run.prices.complete': 'All prices are in',
  'run.prices.edit': 'Change a price',
  'run.prices.titleDone': 'Prices',
  'run.gauge.bought': 'Bought {done}/{total}',
  'run.gauge.spent': 'spent {total}',
  'run.gauge.split': '(cash {cash} · transfer {transfer})',
  'run.gauge.progressLabel': 'Purchase progress',
  'run.gauge.notFound': 'not found {n}',
  'run.sessions.collapsed': '{n, plural, one {# order} other {# orders}}',
  'run.confirm.startDelivery.pendingExtras':
    'Not handled yet — other items the stores asked for ({n}): {names}. Once delivery starts they no longer show on the purchase page.',
  'approval.changed.title': 'This order changed after you opened it',
  'approval.changed.body': 'The changed lines are marked. Approve once you have looked at them.',
  'approval.changed.ack': "I've seen it",
  'approval.changed.line': 'Changed: {from} → {to} {unit}',
  'approval.changed.removed': '{item}: {from} {unit} → removed',
  'approval.zeroed': 'Set to 0 in review — tap + to bring it back',
  'approval.allZeroRejectOnly':
    'Every line is set to 0 and there are no other items, so it cannot be approved. Bring a line back, or reject the order.',
  'approval.toast.withdrawnWhileOpen': 'The submitter withdrew the order you had open.',
  'approval.toast.decidedElsewhere': 'Another reviewer has already decided the order you had open.',
  'finance.view.label': 'View',
  // fix/stock-settle-catalog (2026-11-01): DX-INV-1 / DX-SAL-1 / DX-DSH-1 / DX-CLS-3 / DX-CAT-*.
  'inventory.errors.countRequired': 'Enter the quantity on the shelf.',
  'inventory.errors.countNegative': "The count can't be negative. Enter 0 if there is none.",
  'inventory.errors.countNotNumber': 'Enter a number, e.g. 12.5.',
  'inventory.errors.countDecimals': 'At most 3 decimal places.',
  'inventory.errors.countTooLarge': 'That is too large: at most 99,999,999.',
  'inventory.badge.negative': 'Below zero — count it',
  'inventory.count.title': 'Count stock',
  'inventory.count.hint': 'Type what is on the shelf. Rows left empty are not counted.',
  'inventory.count.onHand': 'In stock: {qty}',
  'inventory.count.fieldAria': 'Counted: {name}',
  'inventory.count.save': '{n, plural, one {Save # count} other {Save # counts}}',
  'inventory.count.fixRows': '{n, plural, one {# row needs fixing} other {# rows need fixing}}',
  'inventory.count.saveDiffer':
    '{n, plural, one {Save # count} other {Save # counts}} · {differ, plural, one {# differs} other {# differ}}',
  'inventory.count.saved': '{n, plural, one {# count saved.} other {# counts saved.}}',
  'inventory.count.empty': 'No products in the catalog yet',
  'sales.toast.recordedNegative': 'Recorded. Stock is now below zero for: {items}. Count it soon.',
  'sales.toast.recordedNegativeMore':
    'Recorded. Stock is now below zero for: {items} and {n} more products. Count them soon.',
  'dishes.errors.archivedIngredient':
    'The recipe has an archived product. Pick another product or remove that row.',
  'dishes.errors.archivedIngredientRow':
    'This product is archived. Pick another one or remove this row.',
  'dishes.label.archivedSku': '{name} (archived)',
  'dishes.empty.readOnlyDescription': 'The menu is kept by an administrator. You can view it here.',
  'settlement.errors.moneyEmpty': '{field}: enter 0 if there is no amount.',
  'settlement.errors.moneyNegative': "{field}: can't be negative.",
  'settlement.errors.moneyNotNumber': '{field}: enter a number, e.g. 1250.50.',
  'settlement.errors.moneyDecimals': '{field}: at most 2 decimal places.',
  'settlement.errors.moneyTooLarge':
    '{field}: too large — at most 12 digits before the decimal point.',
  'settlement.errors.itemAmountEmpty': '{field}: enter the amount.',
  'settlement.errors.itemAmountZero': '{field}: must be more than 0.',
  'settlement.errors.itemReasonEmpty': '{field}: enter a reason.',
  'ops.activity.orderOf': 'order of {date}',
  'ops.purge.block.notSuperAdmin': 'Only a super admin can delete here.',
  'ops.purge.block.inRun': 'In a run — delete the run instead.',
  'ops.purge.block.othersOrder':
    "This is {name}'s order. Only your own test orders can be deleted here.",
  'ops.purge.block.othersLines':
    "Someone else added items to this order, so it can't be deleted here.",
  'ops.purge.block.orderActedOn':
    "Someone else has reviewed or handled this order, so it isn't test data.",
  'ops.purge.block.runForeign': "It holds other people's orders, so it can't be deleted here.",
  'ops.purge.block.runActedOn':
    "Someone else has taken over, bought or received it, so it isn't test data.",
  'ops.maint.scopeSameDay': 'From {date} itself: {orders}, {runs}.',
  'ops.maint.scopeLinkedTitle': 'Also deleted, from other dates, because they are linked to these:',
  'ops.maint.scopeLinkedOrders': '{orders} of {date} · {store}',
  'ops.maint.confirmPurgeByName': 'Type the workspace name "{name}" to confirm.',
  'ops.maint.confirmPurgeNameLabel': 'Workspace name',
  'ops.maint.confirmPurgeNamePlaceholder': 'Type the workspace name',
  // Attendance (2026-11-05).
  'nav.attendance': 'Attendance',
  'nav.short.attendance': 'Clock',
  'admin.section.attendance': 'Attendance',
  'admin.section.attendanceHint': 'Who came, shift roster, clock-in rules',
  'admin.section.attendanceEnrollHint': 'Faces to approve: {n}',
  'admin.section.invite': 'Invite',
  'admin.section.inviteHint': 'Add someone to {store}',
  'admin.section.inviteHintMany': 'Add someone to a store',
  'permission.attendance.clock': 'Clock in and out at their stores',
  'permission.attendance.manage': 'Plan shifts, review and correct attendance',
  'permission.group.attendance': 'Attendance',
  'attendance.notEnabled.title': 'Clocking in is not switched on for you',
  'attendance.notEnabled.body':
    'Ask your store manager to switch it on for you in the attendance settings.',
  'attendance.kind.in': 'In',
  'attendance.kind.out': 'Out',
  'attendance.source.manual': 'added by manager',
  'attendance.source.self': 'own punch',
  'attendance.clock.in': 'Clock in',
  'attendance.clock.out': 'Clock out',
  'attendance.clock.locating': 'Finding your location…',
  'attendance.clock.doneIn': 'Clocked in at {time}',
  'attendance.clock.doneOut': 'Clocked out at {time}',
  'attendance.clock.punches': 'Recent punches',
  'attendance.clock.noShiftToday': 'No shift planned today',
  'attendance.clock.shiftToday': 'Shift today: {times}',
  'attendance.clock.shiftFromYesterday': 'Shift from yesterday: {times}',
  'attendance.clock.yesterday': 'Yesterday',
  'attendance.clock.upcoming': 'Next shifts',
  'attendance.clock.offlineTitle': 'No connection',
  'attendance.clock.offlineBody': 'Clocking in needs a connection; it is not saved to send later.',
  'attendance.clock.otherDeviceTitle': 'This is not your registered phone',
  'attendance.clock.otherDeviceBody':
    'Clock in and out from the phone you used the first time, or ask your manager to unbind it.',
  'attendance.rules.deviceLine': 'Only from your registered phone',
  'attendance.rules.geoLine': 'Within {radius} m of the store',
  'attendance.location.openSettings': 'Open location settings',
  'attendance.location.denied.title': 'Location access is off',
  'attendance.location.denied.body':
    'This store checks where you clock in. Allow location for this app in Telegram, then try again.',
  'attendance.location.unavailable.title': 'Location unavailable',
  'attendance.location.unavailable.body': 'Turn on location services on the phone and try again.',
  'attendance.location.timeout.title': 'Location took too long',
  'attendance.location.timeout.body':
    'Step closer to a window or outside for a moment and try again.',
  'attendance.view.sheet': 'Attendance',
  'attendance.view.roster': 'Roster',
  'attendance.view.settings': 'Settings',
  'attendance.admin.noStoreTitle': 'No store to manage',
  'attendance.admin.noStoreBody': 'Attendance is managed per store; you manage none yet.',
  'attendance.admin.otherStoreTitle': 'Not managed at this store',
  'attendance.admin.otherStoreBody': 'You manage attendance at another store. Tap the store name at the top to switch to it.',
  'attendance.admin.enrollBanner': "Faces waiting for your approval: {n}. Until then these people can't clock in.",
  'attendance.admin.enrollBannerAction': 'Check',
  'attendance.nav.prev': 'Previous',
  'attendance.nav.next': 'Next',
  'attendance.nav.today': 'Today',
  'attendance.duration.minutes': '{m} min',
  'attendance.duration.hours': '{h} h',
  'attendance.duration.hoursMinutes': '{h} h {m} min',
  'attendance.flag.onDuty': 'At work',
  'attendance.flag.upcoming': 'Not started',
  'attendance.flag.absent': 'Absent',
  'attendance.flag.missingIn': 'No clock-in',
  'attendance.flag.missingOut': 'No clock-out',
  'attendance.flag.unscheduled': 'No shift planned',
  'attendance.flag.lateBy': 'Late {m} min',
  'attendance.flag.earlyBy': 'Left {m} min early',
  'attendance.sheet.emptyTitle': 'Nobody to show',
  'attendance.sheet.emptyBody':
    'Switch clocking on for people in Settings, or plan shifts in Roster.',
  // ATT-18: one piece per count, each shown only when it is not zero (UI-3).
  'attendance.sheet.summaryOnDuty': 'At work {n}',
  'attendance.sheet.summaryLate': 'Late {n}',
  'attendance.sheet.summaryAbsent': 'Absent {n}',
  'attendance.sheet.planned': 'Shift {times}',
  'attendance.sheet.noShift': 'No shift planned',
  'attendance.sheet.memberDayHint':
    'Punches for this day. Wrong ones are voided with a reason, never deleted.',
  'attendance.sheet.noPunches': 'No punches this day.',
  'attendance.sheet.manualBy': 'Added by {name}: {reason}',
  // A clock-in's kind (the app) or time (the month's file) with the day it
  // was made on, when that is not the row's day: an overnight shift's
  // clock-out.
  'attendance.sheet.madeOn': '{label} ({date})',
  // ATT-16: a punch a manager added, in the day sheet's row (it was a bare "*").
  'attendance.sheet.manualMark': '{time} (manual)',
  'attendance.sheet.selfAt': 'Own punch, {m} m from the store',
  'attendance.sheet.voidedBy': 'voided by {name}: {reason}',
  'attendance.void.action': 'Void',
  'attendance.void.confirm': 'Void this punch',
  'attendance.void.reasonLabel': 'Why void the {time} punch?',
  'attendance.void.reasonPlaceholder': 'e.g. tapped by mistake',
  'attendance.manual.title': 'Add a missed punch',
  'attendance.manual.time': 'Time',
  'attendance.manual.reason': 'Reason',
  'attendance.manual.reasonPlaceholder': 'e.g. phone battery was flat',
  'attendance.manual.save': 'Add punch',
  'attendance.manual.saved': 'Punch added',
  'attendance.roster.weekOf': '{from} – {to}',
  'attendance.roster.add': '+ Shift',
  'attendance.roster.none': 'No shifts',
  'attendance.roster.nextDay': '(next day)',
  'attendance.roster.noPeople': 'Nobody works at this store yet; assign people to it under Stores.',
  'attendance.roster.copyLastWeek': "Copy last week's shifts to this week",
  'attendance.roster.copied': 'Copied {copied}; {skipped} skipped because they clashed',
  'attendance.shift.addTitle': 'Add a shift',
  'attendance.shift.editTitle': 'Edit shift',
  'attendance.shift.person': 'Person',
  'attendance.shift.start': 'Starts',
  'attendance.shift.end': 'Ends',
  'attendance.shift.overnightHint': 'Ends the next day.',
  'attendance.shift.sameTimes': 'The start and the end cannot be the same time.',
  'attendance.shift.note': 'Note',
  'attendance.shift.notePlaceholder': 'e.g. kitchen',
  'attendance.shift.delete': 'Delete shift',
  // Review MWB-06 (V7): deleting a shift asks first; the Undo stays.
  'attendance.shift.deleteConfirm': 'Delete this shift?',
  'attendance.toast.punchReviewed': 'Punch checked',
  'attendance.toast.punchVoided': 'Punch voided',
  'attendance.toast.enrollApproved': 'Face approved',
  'attendance.toast.enrollRejected': 'Face photos sent back',
  'attendance.toast.overtimeApproved': 'Overtime approved',
  'attendance.toast.overtimeRejected': 'Marked as not overtime',
  'attendance.toast.shiftSaved': 'Shift saved',
  'attendance.toast.shiftDeleted': 'Shift deleted',
  'attendance.toast.shiftRestored': 'Shift restored',
  'attendance.toast.clockingOn': 'Clock-in turned on',
  'attendance.toast.clockingOff': 'Clock-in turned off',
  'attendance.toast.deviceReset': 'Phone unbound',
  'attendance.toast.enrollReset': 'Asked to enroll again',
  'attendance.settings.people': 'Who clocks in',
  'attendance.settings.peopleHint':
    'Switched on, the person gets an Attendance tab and must clock in and out.',
  'attendance.settings.peopleEmpty': "Nobody in this store's team yet",
  'attendance.settings.deviceBound': 'Phone registered',
  'attendance.settings.deviceNotYet': 'Phone registers at the next punch',
  'attendance.settings.resetDevice': 'Unbind phone',
  'attendance.settings.resetDeviceConfirm':
    "Unbind {name}'s phone? The next punch registers the phone it comes from.",
  'attendance.settings.rules': 'Clock-in rules',
  'attendance.settings.requireDevice': 'Registered phone only',
  'attendance.settings.requireDeviceHint': 'Stops someone else clocking in from their own phone.',
  'attendance.settings.requireGeo': 'Must be at the store',
  'attendance.settings.requireGeoHint':
    "Checks the phone's location against the store. Location can be faked by special apps, so combine it with the other checks.",
  'attendance.settings.geoSet': 'Store location: {lat}, {lng}',
  'attendance.settings.geoNotSet': 'Store location not set yet',
  'attendance.settings.useHere': 'Use where I am now',
  'attendance.settings.locationNeeded': 'Set the store location first: tap "{action}".',
  'attendance.settings.geoCoarse':
    'The phone placed you within {m} m only; try again by a window for a closer fix.',
  'attendance.settings.radius': 'Radius (meters)',
  'attendance.settings.radiusHint': '20 to 5000. Indoors, phones are often 30–80 m off.',
  'attendance.settings.grace': 'Grace minutes',
  'attendance.settings.graceHint':
    'Clocking in this many minutes after the start is not counted as late.',
  'attendance.settings.saved': 'Clock-in rules saved',
  // I18N1-08: a clock-out falls back to this too; it said "clock in".
  'attendance.errors.punchFailed': 'Could not record the punch. Try again.',
  'attendance.errors.saveFailed': 'Could not save. Try again.',
  'attendance.errors.notEnabled': 'Clocking in is not switched on for you at this store.',
  'attendance.errors.otherDevice':
    'This is not your registered phone. Use that phone, or ask your manager to unbind it.',
  'attendance.errors.locationRequired': 'This store needs your location to clock in.',
  'attendance.errors.locationInaccurate':
    'Your location is only known to within {accuracy} m; step closer to a window and try again.',
  'attendance.errors.outsideArea':
    'You are {distance} m from the store; clocking in works within {radius} m of it.',
  'attendance.errors.alreadyClockedIn': 'You are already clocked in.',
  'attendance.errors.notClockedIn': 'You have not clocked in yet.',
  'attendance.errors.memberNotInStore': 'This person does not work at this store.',
  'attendance.errors.shiftOverlap': 'This person already has a shift at that time.',
  'attendance.errors.shiftNotFound': 'This shift no longer exists.',
  'attendance.errors.punchNotFound': 'This punch no longer exists.',
  'attendance.errors.alreadyVoided': 'This punch is already voided.',
  'attendance.errors.futureTime': 'That time has not come yet.',
  'attendance.errors.tooOld': 'That day is too long ago to change.',
  'attendance.errors.rangeTooLong': 'Pick at most two months at a time.',
  'attendance.errors.badRange': 'The start date is after the end date.',
  'attendance.errors.sameWeek': 'Pick a different week to copy to.',
  'attendance.errors.geoMissing': 'Set the store location first.',
  'notify.attendance.remindIn.title': 'Time to clock in',
  'notify.attendance.remindIn.body':
    'Your shift at {store} started at {start}. Open Compass to clock in.',
  'notify.attendance.remindOut.title': 'Did you clock out?',
  'notify.attendance.remindOut.body':
    'Your shift at {store} ended at {end}, but there is no clock-out yet.',
  'notify.attendance.absent.title': 'Not clocked in',
  'notify.attendance.absent.body':
    '{name} has not clocked in at {store}; the shift started at {start}.',
  'attendance.pay.owed': 'Owed {net}',
  'attendance.pay.owedDeducted': 'Owed {net} (late / early: −{deduction})',
  'attendance.pay.absent': 'Absent: no pay',
  'attendance.pay.needsReview': 'Pay waits until the attendance is checked',
  'attendance.pay.noRate': 'No daily wage set',
  'attendance.overtime.askTitle': 'Why are you clocking out late?',
  'attendance.overtime.askBody':
    'Time past the end of your shift: {duration}. Overtime counts once your manager approves it.',
  'attendance.overtime.reasonPlaceholder': 'e.g. stocktake after closing',
  'attendance.overtime.badge.pending': 'Overtime {duration} · to approve',
  'attendance.overtime.badge.approved': 'Overtime {duration} · approved',
  'attendance.overtime.badge.rejected': 'Overtime {duration} · not approved',
  'attendance.overtime.reasonLine': 'Reason: {reason}',
  'attendance.overtime.noReason': 'No reason given',
  'attendance.overtime.decidedBy': 'decided by {name}',
  'attendance.overtime.approve': 'Approve',
  'attendance.overtime.reject': 'Not overtime',
  'attendance.settings.dailyWage': 'Daily wage',
  'attendance.settings.dailyWageNotSet': 'Not set',
  'attendance.settings.wageSaved': 'Daily wage saved from today on',
  'attendance.settings.overtimeAfter': 'Overtime after (minutes)',
  'attendance.settings.overtimeAfterHint':
    'A clock-out this long after the shift asks the person why, and waits for your approval. Lengthen the shift in the roster for planned overtime.',
  'attendance.errors.overtimeReasonRequired': 'Say why you are clocking out late.',
  'attendance.errors.overtimeNotFound': 'This overtime no longer exists.',
  'settlement.wages.fromAttendance': 'From attendance',
  'settlement.wages.fromAttendanceNone': 'No attendance to pay for this day.',
  'settlement.wages.fromAttendanceNeedsReview':
    '{n, plural, one {# person needs} other {# people need}} the manager to check attendance first.',
  'settlement.wages.fromAttendanceAdded':
    '{n, plural, one {# wage} other {# wages}} added from attendance, marked unpaid.',
  'settlement.wages.fromAttendanceReason': 'Attendance: daily wage {wage}',
  'settlement.wages.fromAttendanceReasonDeducted':
    'Attendance: daily wage {wage}, late {late} min, left early {early} min, −{deduction}',
  'settlement.wages.fromAttendanceFailed': 'Could not read attendance. Try again.',
  'attendance.export.title': 'Monthly Excel',
  'attendance.export.hint':
    'Every person and day of the month: shifts, clock-in and clock-out times, late and early minutes, pay and overtime.',
  'attendance.export.button': 'Export to Excel',
  'attendance.export.failed': 'Could not export. Try again.',
  'attendance.export.linkExpired': 'This download link has expired. Export again from the app.',
  'attendance.export.noAccess': 'You do not have access to this file.',
  'attendance.export.fileName': 'Attendance-{store}-{month}.xlsx',
  'attendance.export.manualMark': '{time} (manual)',
  'attendance.export.sheetSummary': 'Summary',
  'attendance.export.sheetDays': 'By day',
  'attendance.export.status.payable': 'Paid day',
  'attendance.export.status.absent': 'Absent',
  'attendance.export.status.needsReview': 'To check',
  'attendance.export.status.inProgress': 'Not finished',
  'attendance.export.status.noRate': 'No daily wage',
  'attendance.export.overtime.pending': 'To approve',
  'attendance.export.overtime.approved': 'Approved',
  'attendance.export.overtime.rejected': 'Not approved',
  'attendance.export.col.name': 'Name',
  'attendance.export.col.date': 'Date',
  'attendance.export.col.shift': 'Shift',
  'attendance.export.col.in': 'Clock-in',
  'attendance.export.col.out': 'Clock-out',
  'attendance.export.col.plannedMinutes': 'Planned (min)',
  'attendance.export.col.workedMinutes': 'Worked (min)',
  'attendance.export.col.lateMinutes': 'Late (min)',
  'attendance.export.col.earlyMinutes': 'Left early (min)',
  'attendance.export.col.status': 'Pay',
  'attendance.export.col.dailyWage': 'Daily wage',
  'attendance.export.col.deduction': 'Deducted',
  'attendance.export.col.net': 'Owed',
  'attendance.export.col.overtimeMinutes': 'Overtime (min)',
  'attendance.export.col.overtimeStatus': 'Overtime status',
  'attendance.export.col.overtimeReason': 'Overtime reason',
  'attendance.export.col.daysScheduled': 'Shift days',
  'attendance.export.col.daysWorked': 'Days worked',
  'attendance.export.col.daysAbsent': 'Days absent',
  'attendance.export.col.daysReview': 'Days to check',
  'attendance.export.col.lateTimes': 'Times late',
  'attendance.export.col.workedHours': 'Hours worked',
  'attendance.export.col.overtimeApproved': 'Overtime approved (min)',
  'attendance.export.col.overtimePending': 'Overtime to approve (min)',
  'attendance.export.col.attendance': 'Attendance',
  'attendance.export.flag.ok': 'As planned',
  'attendance.export.flag.absent': 'Absent',
  'attendance.export.flag.missingIn': 'No clock-in',
  'attendance.export.flag.missingOut': 'No clock-out',
  'attendance.export.flag.unscheduled': 'No shift',
  'attendance.export.flag.late': 'Late',
  'attendance.export.flag.early': 'Left early',
  'attendance.export.flag.onDuty': 'At work',
  'attendance.export.flag.upcoming': 'Not started',
  'attendance.photo.face': 'Face',
  'attendance.photo.scene': 'Place',
  'attendance.photo.show': 'Show photos',
  'attendance.errors.photoRequired': 'Clocking needs the photos taken on the spot.',
  'attendance.errors.photoInvalid': 'The photo could not be read. Take it again.',
  'attendance.face.match': 'Face matches',
  'attendance.face.mismatch': 'Face does not match',
  'attendance.face.enrolled': 'Face registered',
  'attendance.face.unchecked': 'Face not checked',
  'attendance.face.score': 'similarity {score}%',
  'attendance.face.showRef': 'Show',
  'attendance.face.hideRef': 'Hide',
  'attendance.errors.faceNotFound':
    'No face found in the photo. Face the camera in good light and take it again.',
  'attendance.errors.faceCheckUnavailable':
    'The face check is not available right now. Try again later.',
  'attendance.export.col.face': 'Face',
  'attendance.export.face.match': 'Matches',
  'attendance.export.face.mismatch': 'Does not match',
  'attendance.export.face.enrolled': 'Registered',
  'attendance.export.face.unchecked': 'Not checked',
  'attendance.errors.livenessRequired':
    'This store needs the face check to clock in. Reopen the app and try again.',
  'attendance.errors.livenessExpired': 'The face check took too long. Start again.',
  'attendance.errors.livenessFailed':
    'The face check did not pass: do each move the screen asks for.',
  'attendance.errors.livenessOtherFace':
    'The moves could not be matched to your face: keep only your own face in the frame.',
  'attendance.errors.borrowNoFace': 'This colleague has not enrolled their face yet.',
  'attendance.errors.borrowFaceMismatch': 'The face does not match this colleague.',
  'attendance.errors.notColleague': 'On your phone you can clock in only colleagues of this store.',
  'attendance.live.lookTitle': 'Look at the camera',
  'attendance.live.turnLeft': 'Turn your head left',
  'attendance.live.turnRight': 'Turn your head right',
  'attendance.live.autoHint':
    'Follow the prompt; the photo is taken by itself once your head is in place.',
  'attendance.live.guide.noFace': 'No face in view',
  'attendance.live.guide.manyFaces': 'Only one face, please',
  'attendance.live.guide.lookStraight': 'Look straight at the camera',
  'attendance.live.guide.turnMore': 'Turn a little more',
  'attendance.live.progress': 'Face photos {done}/{total}',
  'attendance.live.flaggedNote': 'This punch is marked for your managers to check.',
  'attendance.live.badge.pass': 'Live face',
  'attendance.live.badge.fail': 'Liveness failed',
  'attendance.live.badge.unchecked': 'Liveness not checked',
  'attendance.photo.left': 'Turned left',
  'attendance.photo.right': 'Turned right',
  'attendance.borrow.open': 'Clock in a colleague on this phone',
  'attendance.borrow.doneIn': '{name} clocked in at {time}',
  'attendance.borrow.doneOut': '{name} clocked out at {time}',
  'attendance.borrow.badge': "Colleague's phone",
  'attendance.borrow.via': "Clocked on {name}'s phone",
  'attendance.device.newBadge': 'New phone',
  'attendance.export.col.checks': 'Checks',
  'attendance.export.check.livenessFailed': 'Liveness failed',
  'attendance.export.check.borrowed': "On {name}'s phone",
  'attendance.export.check.newDevice': 'New phone',
  'notify.attendance.borrowedPhone.title': "Clocked on a colleague's phone",
  'notify.attendance.borrowedPhone.body':
    "{name} clocked at {store} at {time} on {owner}'s phone. The face matched.",
  'notify.attendance.newDevice.title': 'Clocked from a new phone',
  'notify.attendance.newDevice.body':
    '{name} clocked at {store} at {time} from a phone that is not their registered one. The face matched. If it is their phone from now on, unbind the old one in the attendance settings.',
  'notify.attendance.clockedInForYou.title': 'You were clocked in',
  'notify.attendance.clockedInForYou.body':
    "You were clocked in at {store} at {time} on {owner}'s phone. If this was not you, tell your manager.",
  'notify.attendance.clockedOutForYou.title': 'You were clocked out',
  'notify.attendance.clockedOutForYou.body':
    "You were clocked out at {store} at {time} on {owner}'s phone. If this was not you, tell your manager.",
  'attendance.live.preparing':
    'Getting face tracking ready. The first time it downloads a few MB; please wait.',
  'attendance.live.preparingLabel': 'Getting face tracking ready',
  'attendance.live.preparingPercent': 'Getting face tracking ready: {percent}%',
  'attendance.live.slow': 'The network is slow; face tracking is still downloading. Please wait.',
  'attendance.errors.consentRequired': 'Agree to the face check first.',
  'attendance.errors.borrowNoConsent':
    'This colleague has not agreed to the face check yet. They agree on their own phone first.',
  'attendance.errors.livenessNeeded': 'This time the check also needs the head turns.',
  'attendance.errors.notRecognized':
    'The face was not recognized as anyone at this store. Try again in good light, or ask a manager to add the punch.',
  'attendance.borrow.identifyHint':
    'Your colleague looks at the camera; the app recognizes who it is.',
  'attendance.consent.title': 'Face check',
  'attendance.consent.intro':
    'Clock-ins and clock-outs are checked by face, so nobody can clock for someone else.',
  'attendance.consent.kept':
    'Your enrolled face photos and the punch photos are kept; punch photos are deleted after 90 days.',
  'attendance.consent.who':
    "Only your store's managers see them. They are used only for attendance.",
  'attendance.consent.withdrawNote':
    'You can withdraw on this screen at any time; your enrolled face is then deleted, and a manager adds your punches by hand.',
  'attendance.consent.agree': 'I agree',
  'attendance.consent.notNow': 'Not now',
  'attendance.consent.withdraw': 'Withdraw face check consent',
  'attendance.consent.withdrawTitle': 'Withdraw consent?',
  'attendance.consent.withdrawBody':
    'Your enrolled face is deleted. You then cannot clock on the phone; a manager adds your punches by hand.',
  'attendance.face.like': 'Looks like {name}',
  'attendance.live.badge.passive': 'Real face (photo)',
  'attendance.view.review': 'To check',
  'attendance.review.emptyTitle': 'Nothing to check',
  'attendance.review.emptyBody':
    "Marked punches of the last two weeks show here: a face that does not match, a failed liveness check, a colleague's phone, a new phone.",
  'attendance.review.ok': 'Looks fine',
  'attendance.review.overtimeTitle': 'Overtime waiting for you',
  'attendance.review.overtimeBody':
    'Waiting: {count}. Approve or reject them in the Attendance view.',
  'attendance.export.check.faceLike': 'Looks like {name}',
  'attendance.errors.faceNotEnrolled':
    'Enroll your face first; you can clock once a manager approves it.',
  'attendance.errors.faceMismatch':
    'This face does not match yours, so the punch was not recorded.',
  'attendance.errors.enrollRejected': 'Some photos could not be used. Enroll again.',
  'attendance.errors.enrollmentNotFound': 'This enrollment is no longer waiting for approval.',
  'attendance.errors.enrollOwn': 'You cannot approve your own face. Another manager approves it.',
  'attendance.errors.enrollNoteRequired': 'Say why the enrollment is sent back.',
  'attendance.errors.enrollFailed': 'Could not submit the face enrollment.',
  'attendance.face.refusedBody':
    'Try again facing the camera in good light. If it still fails, ask a manager to add the punch.',
  'attendance.face.cannotTitle': 'This phone cannot take the face photos',
  'attendance.face.cannotBody':
    "The camera or face tracking does not work here. Clock on a colleague's phone, or ask a manager to add the punch.",
  'attendance.face.cannotDenied':
    'Camera access is off. Allow the camera for Telegram in the phone settings, then try again.',
  'attendance.enroll.start': 'Enroll my face',
  'attendance.enroll.redo': 'Enroll my face again',
  'attendance.enroll.again': 'Start over',
  'attendance.enroll.newPending':
    'Your new face enrollment is waiting for approval; the current one stays in use until then.',
  'attendance.enroll.card.none.title': 'Enroll your face first',
  'attendance.enroll.card.none.body':
    'Clocking is by face only. Look into a circle and slowly turn your head (under a minute); you can clock once a manager approves it.',
  'attendance.enroll.card.pending.title': "Waiting for a manager's approval",
  'attendance.enroll.card.pending.body':
    'Your face photos are with the manager. You can clock once they are approved.',
  'attendance.enroll.card.rejected.title': 'Face enrollment sent back',
  'attendance.enroll.card.rejected.body': 'Enroll your face again.',
  'attendance.enroll.card.approved.title': 'Face enrolled',
  'attendance.enroll.card.approved.body': 'You can clock in and out by face.',
  'attendance.enroll.card.note': "Manager's note: {note}",
  'attendance.enroll.hint':
    'Hold the phone at eye level in good light, without a hat or mask. Nothing to tap: the photos are taken by themselves.',
  'attendance.enroll.pose.front': 'Look straight',
  'attendance.enroll.pose.left': 'Turn left',
  'attendance.enroll.pose.right': 'Turn right',
  'attendance.enroll.pose.up': 'Chin up a little',
  'attendance.enroll.pose.down': 'Chin down a little',
  'attendance.enroll.pose.front2': 'Look straight again',
  'attendance.enroll.rejectedTitle': 'Some photos could not be used',
  'attendance.enroll.problemLine': '{pose}: {problem}',
  'attendance.enroll.problem.noFace': 'no face found',
  'attendance.enroll.problem.manyFaces': 'more than one person',
  'attendance.enroll.problem.small': 'face too far away',
  'attendance.enroll.problem.dark': 'too dark',
  'attendance.enroll.problem.bright': 'too bright',
  'attendance.enroll.problem.blurry': 'blurry',
  'attendance.enroll.problem.notFacing': 'not facing the camera',
  'attendance.enroll.problem.notTurned': 'head not turned enough',
  'attendance.enroll.problem.otherPerson': 'does not look like the same person',
  'attendance.enroll.problem.spoof': 'does not look like a real face',
  'attendance.enroll.problem.unknown': 'could not be used',
  'attendance.enroll.cannotBody':
    'The camera or face tracking does not work on this phone. Enroll on another phone with your own Telegram account.',
  'attendance.enroll.status.approved': 'Face enrolled',
  'attendance.enroll.status.pending': 'Face waiting for approval',
  'attendance.enroll.status.rejected': 'Face sent back; not enrolled',
  'attendance.enroll.status.none': 'Face not enrolled yet',
  'attendance.enroll.reset': 'Ask to enroll again',
  'attendance.enroll.resetConfirm':
    "Delete {name}'s enrolled face? They cannot clock until they enroll again and it is approved.",
  'attendance.enroll.photoAlt': '{name}: {pose}',
  'attendance.rules.faceOnlyLine': 'Clock by face only: the photos are taken by themselves',
  'attendance.settings.faceOnly': 'Face check: always on',
  'attendance.settings.faceOnlyHint':
    'Everyone clocks by face. Each person enrolls their face once and a manager approves it under To check.',
  'attendance.review.enrollTitle': 'Face enrollments to approve',
  'attendance.review.enrollInUse': 'Face in use now:',
  'attendance.review.enrollOwn': 'Your own face: another manager approves it.',
  'attendance.review.enrollApprove': 'Approve',
  'attendance.review.enrollReject': 'Send back',
  'attendance.review.enrollReasonLabel': 'Why is it sent back?',
  'attendance.review.enrollReasonPlaceholder': 'e.g. not this person, too dark',
  'attendance.live.guide.closer': 'Come a little closer',
  'attendance.live.guide.chinUp': 'Lift your chin a little',
  'attendance.live.guide.chinDown': 'Lower your chin a little',
  'notify.attendance.faceEnrollPending.title': 'Face enrollment to approve',
  'notify.attendance.faceEnrollPending.body':
    '{name} enrolled their face at {store}. Check the photos under Attendance → To check.',
  'notify.attendance.faceEnrollApproved.title': 'Face enrollment approved',
  'notify.attendance.faceEnrollApproved.body':
    'Your face is approved at {store}. You can clock in and out by face now.',
  'notify.attendance.faceEnrollRejected.title': 'Face enrollment sent back',
  'notify.attendance.faceEnrollRejected.body':
    'Your face enrollment at {store} was sent back. Reason: "{note}". Please enroll again.',
  'attendance.enroll.phase.position': 'Put your face in the circle',
  'attendance.enroll.phase.circle': 'Slowly move your head in a circle',
  'attendance.enroll.phase.final': 'Look at the camera once more',
  'attendance.enroll.phase.sending': 'Checking the photos…',
  'attendance.enroll.phase.done': 'Face enrolled',
  'attendance.enroll.circleHint':
    'Keep looking at the screen and turn your head until the whole ring is green.',
  'attendance.enroll.slowHint': 'Go a little slower and make the circle a little wider.',
  'attendance.enroll.doneHint':
    'Sent to your manager for approval. You can clock once it is approved.',
  'attendance.enroll.center': 'Move your face to the middle of the circle',
  'attendance.enroll.pose.upleft': 'Up and left',
  'attendance.enroll.pose.upright': 'Up and right',
  'attendance.enroll.pose.downleft': 'Down and left',
  'attendance.enroll.pose.downright': 'Down and right',
  'attendance.enroll.errorCode': 'Details for support: {code}',
  'attendance.map.label': 'Map of the clock-in area',
  'attendance.map.dragHint': 'Drag the pin to the store; the circle is where people can clock in.',
  'attendance.map.whereAmI': 'Show where I am',
  'attendance.map.inside': 'You are inside the area, {m} m from the store.',
  'attendance.map.outside': 'You are outside the area: {m} m too far.',
  'attendance.map.accuracy': 'Location accuracy ±{m} m',
  'attendance.map.punches': 'Where they clocked',
  'attendance.live.blinkTitle': 'Blink',
  'attendance.live.mouthTitle': 'Open your mouth',
  'attendance.live.guide.openEyes': 'Open your eyes',
  'attendance.live.guide.closeMouth': 'Close your mouth first',
  'admin.errors.memberHasAttendance':
    "This person has attendance records, so they can't be removed. Suspend them instead: the records are kept.",
  'attendance.errors.manageOwn':
    "You can't change your own attendance or wage. Ask another manager or a super admin.",
  'attendance.errors.identifyIsOwner':
    "That's your own face. To clock yourself in or out, use the Clock in / Clock out button.",
  'attendance.errors.photoReused': 'These pictures were sent before. Do the face check again.',
  'attendance.sheet.ownHint':
    'Your own attendance and wage: another manager or a super admin changes them.',
  'attendance.flag.missedShift': 'Missed a shift',
  'attendance.export.flag.missedShift': 'Missed a shift',
  'settlement.wages.fromAttendanceReasonMissed':
    'Attendance: daily wage {wage}, late {late} min, left early {early} min, missed shift {missed} min, −{deduction}',
  'attendance.errors.justPunched': 'Clocked a moment ago ({time}). No need to clock again.',
  'attendance.errors.undoNotYours':
    'Only a colleague punch just made on this phone can be taken back here.',
  'attendance.errors.undoTooLate':
    'More than 2 minutes have passed. Ask a manager to void the punch.',
  'attendance.voidReason.wrongPerson': 'wrong person, taken back on the phone that clocked it',
  'notify.attendance.punchUndone.title': 'Colleague punch taken back',
  'notify.attendance.punchUndone.body':
    "{owner}'s phone clocked {name} at {store} at {time}, but it was someone else. The punch was taken back on that phone.",
  'notify.attendance.punchUndoneForYou.title': 'Punch in your name taken back',
  'notify.attendance.punchUndoneForYou.body':
    "{owner}'s phone clocked you at {store} at {time}, but it was someone else. The punch was taken back and does not count for you.",
  'attendance.punch.colleagueTitle': 'Clock a colleague',
  'attendance.punch.checking': 'Checking, one moment…',
  'attendance.punch.checkingSlow':
    'The connection is slow and it is still sending. Please keep this open.',
  'attendance.punch.checkingLong':
    'Still no answer. You can close this: Attendance will show whether it was recorded. If not, clock again.',
  'attendance.punch.okIn': 'Clocked in',
  'attendance.punch.okOut': 'Clocked out',
  'attendance.punch.told': '{name} and the managers have been told.',
  'attendance.punch.notThem': 'Not {name}',
  'attendance.punch.undone': 'Taken back. Look at the camera again.',
  'attendance.punch.again': 'Try again',
  'attendance.punch.forSelf': 'Clock myself',
  'attendance.punch.done': 'OK',
  'attendance.punch.oneMore': 'One more step: turn your head as shown.',
  'attendance.punch.restart': 'That took too long. Please do it once more.',
  'attendance.punch.netFailed': 'No answer came back: this punch may already be recorded.',
  'attendance.punch.netFailedBody':
    'Tap Try again to check with the same photos. It will not be recorded twice.',
  'attendance.punch.alreadyIn': 'You clocked in at {time} already. No need to clock again.',
  'attendance.punch.alreadyOut': 'You clocked out at {time} already. No need to clock again.',
  'attendance.punch.alreadyInFor': '{name} clocked in at {time} already. No need to clock again.',
  'attendance.punch.alreadyOutFor': '{name} clocked out at {time} already. No need to clock again.',
  'attendance.punch.notRecognizedHint':
    "A colleague first enrolls their face on their own phone and a manager approves it; only then can they clock on someone else's phone. Poor light can also cause this.",
  'attendance.overtime.askBodyFor':
    '{name} stayed past the end of the shift by {duration}. Overtime counts once a manager approves it.',
  'attendance.overtime.continue': 'Continue',
  'attendance.location.outside.title': 'Too far from the store',
  'attendance.location.inaccurate.title': 'Location not precise enough',
  'attendance.punch.preparing': 'Getting ready…',
  'run.errors.listFrozenWhileDelivering':
    "Delivery has started, so the list can't change now. If no store has its goods yet, go back to purchase first.",
  // Owner 2026-11-23: tab groups, the receiving record, the settlement page's history link.
  'nav.group.orders': 'Orders',
  'nav.short.group.orders': 'Orders',
  'nav.group.switchAria': 'Page in this section',
  'confirm.records.title': 'Receiving record',
  'confirm.records.hint': 'What this store received in the last two weeks.',
  'confirm.records.empty': 'Nothing received in the last two weeks.',
  'confirm.records.run': '{date} · trip {n}',
  'confirm.records.confirmedBy': 'Confirmed by {name}',
  'confirm.records.allOk': 'All as expected',
  'confirm.records.problems': '{n, plural, one {# problem} other {# problems}}',
  'confirm.records.received': 'arrived {qty}',
  'confirm.records.revised': 'Corrected after receiving',
  'confirm.records.show': 'Show receiving record',
  'confirm.records.photo': 'Photo of {name}',
  'settlement.viewHistory': "This store's purchase history",
} as const;
