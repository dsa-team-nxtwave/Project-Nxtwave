/*

Author : Rajveer Sharma
Date : 08 Dec 2026
@ Nxtwave

*/

-- migrate:up
-- An instructor (or Senior SDI) can raise an interaction request for one of their students, not only the
-- student for themselves. It is an ordinary request (same queue, lifecycle, slots, student page); this column
-- says which staff member raised it (null = the student did, as every request before this). The raiser is
-- also the one who takes it (sdi_id). Only adds a nullable column: no existing row or rule changes.

ALTER TABLE core.interaction_requests ADD COLUMN raised_by_staff_id bigint REFERENCES core.staff (id);

-- migrate:down
ALTER TABLE core.interaction_requests DROP COLUMN raised_by_staff_id;
