-- 0075_store_business_day.sql
--
-- Roadmap P2-07 (2026-12): the time of day a store's business day starts.
--
-- "Today" was the calendar day everywhere: an order placed, a sale rung up
-- or a daily close filed after midnight by a restaurant still open landed
-- on the next day. With this column a store can say when its day starts,
-- and before that time of day it is still the day before (one function,
-- `businessDate` in packages/contracts, shared by the API and the web).
--
-- The default is 00:00, which is the calendar day: nothing changes for a
-- store until its start is set. No screen sets it yet.
--
-- A constant default: PostgreSQL adds the column without rewriting the
-- table. The check is validated against existing rows, all of which hold
-- the default. Midday is the latest start: later than that, the morning
-- would belong to the day before, which no shop means.
--
-- old-release-safe: the release before this one neither reads nor writes
-- the column; the rows it inserts get the default, which passes the check.

ALTER TABLE inventory.stores
  ADD COLUMN IF NOT EXISTS business_day_starts_at time NOT NULL DEFAULT '00:00';
--> statement-breakpoint
ALTER TABLE inventory.stores
  DROP CONSTRAINT IF EXISTS stores_business_day_starts_at_check;
--> statement-breakpoint
ALTER TABLE inventory.stores
  ADD CONSTRAINT stores_business_day_starts_at_check
  CHECK (business_day_starts_at <= time '12:00');
