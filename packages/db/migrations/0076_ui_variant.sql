-- 0076_ui_variant.sql
--
-- Roadmap P2-02 (2026-12): which of the two interfaces is shown.
--
-- A second interface is being built beside the present one. Both read
-- and write the same data; these two columns only say which one a person
-- is shown: the store's setting for the people who work in it, the
-- person's own setting for everyone else and as an override. The rules
-- are one function, `shellVariant` in packages/contracts.
--
-- Null, the value every existing row gets, is "not set": the present
-- interface. Nothing changes for anyone until a setting is made.
--
-- Nullable columns without a default: PostgreSQL adds them without
-- rewriting the tables. The checks are validated against existing rows,
-- all of which hold null.
--
-- old-release-safe: the release before this one neither reads nor writes
-- these columns; the rows it inserts hold null, which passes the checks.

ALTER TABLE inventory.stores
  ADD COLUMN IF NOT EXISTS ui_variant varchar(16);
--> statement-breakpoint
ALTER TABLE auth.members
  ADD COLUMN IF NOT EXISTS ui_variant varchar(16);
--> statement-breakpoint
ALTER TABLE inventory.stores
  DROP CONSTRAINT IF EXISTS stores_ui_variant_check;
--> statement-breakpoint
ALTER TABLE inventory.stores
  ADD CONSTRAINT stores_ui_variant_check
  CHECK (ui_variant IS NULL OR ui_variant IN ('classic', 'next'));
--> statement-breakpoint
ALTER TABLE auth.members
  DROP CONSTRAINT IF EXISTS members_ui_variant_check;
--> statement-breakpoint
ALTER TABLE auth.members
  ADD CONSTRAINT members_ui_variant_check
  CHECK (ui_variant IS NULL OR ui_variant IN ('classic', 'next'));
