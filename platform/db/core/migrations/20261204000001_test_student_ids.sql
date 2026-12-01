-- migrate:up
/*

Author : Rajveer Sharma
Date : 04 Dec 2026
@ Nxtwave

*/

-- Test student accounts: besides real NIAT IDs (N26H01A0031), core.students accepts IDs of the form
-- NIATTEST + 4 digits (NIATTEST1234), so a test student is obvious anywhere it appears and can never
-- clash with a real one. The sign-in box accepts the same (NIAT_ID in common/auth/student/session.ts).
-- Real IDs are checked exactly as before.

ALTER TABLE core.students DROP CONSTRAINT students_niat_id_check;
ALTER TABLE core.students ADD CONSTRAINT students_niat_id_check
  CHECK (niat_id ~ '^N[0-9]{2}H[0-9]{2}[AB][0-9]{4}$' OR niat_id ~ '^NIATTEST[0-9]{4}$');

-- migrate:down
-- Test students go first (their account, sessions and assignments go with them).
DELETE FROM core.students WHERE niat_id ~ '^NIATTEST[0-9]{4}$';
ALTER TABLE core.students DROP CONSTRAINT students_niat_id_check;
ALTER TABLE core.students ADD CONSTRAINT students_niat_id_check CHECK (niat_id ~ '^N[0-9]{2}H[0-9]{2}[AB][0-9]{4}$');
