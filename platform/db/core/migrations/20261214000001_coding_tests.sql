/*

Author : Rajveer Sharma
Date : 08 Dec 2026
@ Nxtwave

*/

-- migrate:up
-- Coding tests (e.g. the Topin weekly assessments): one test for every level (band 'ALL'), whose results admins
-- and super admins enter or import. Nobody submits them, so there is no instructor lock or due date to chase.
--   entry 'instructors' (default): as before, each instructor enters and submits their own students' results.
--   entry 'admins': results are entered by admins and super admins only.
ALTER TABLE core.weekly_tests DROP CONSTRAINT IF EXISTS weekly_tests_band_check;
ALTER TABLE core.weekly_tests ADD CONSTRAINT weekly_tests_band_check CHECK (band IN ('L0', 'L1', 'L2', 'L3+', 'ALL'));
ALTER TABLE core.weekly_tests ADD COLUMN IF NOT EXISTS entry text NOT NULL DEFAULT 'instructors';
ALTER TABLE core.weekly_tests DROP CONSTRAINT IF EXISTS weekly_tests_entry_check;
ALTER TABLE core.weekly_tests ADD CONSTRAINT weekly_tests_entry_check CHECK (entry IN ('instructors', 'admins'));

-- migrate:down
ALTER TABLE core.weekly_tests DROP CONSTRAINT IF EXISTS weekly_tests_entry_check;
ALTER TABLE core.weekly_tests DROP COLUMN IF EXISTS entry;
DELETE FROM core.weekly_tests WHERE band = 'ALL';
ALTER TABLE core.weekly_tests DROP CONSTRAINT IF EXISTS weekly_tests_band_check;
ALTER TABLE core.weekly_tests ADD CONSTRAINT weekly_tests_band_check CHECK (band IN ('L0', 'L1', 'L2', 'L3+'));
