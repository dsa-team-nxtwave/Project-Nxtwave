/*

Author : Rajveer Sharma
Date : 02 Dec 2026
@ Nxtwave

*/

-- migrate:up
-- Admins and super admins can delete an interaction request or a doubt ticket (after a confirmation in
-- the app). The rows and their history go (ON DELETE CASCADE); this keeps a record of the deletion in
-- core.change_log: who deleted which request or ticket, of which student, and in what state.

ALTER TABLE core.change_log DROP CONSTRAINT change_log_entity_check;
ALTER TABLE core.change_log ADD CONSTRAINT change_log_entity_check
  CHECK (entity IN ('student_assignment', 'student', 'attendance_student', 'staff_role', 'staff', 'student_account', 'curriculum', 'top_k',
                    'student_clearance', 'interaction_slot', 'interaction_request', 'interaction_feedback', 'interaction_cooldown',
                    'doubt_ticket'));

CREATE FUNCTION core.log_interaction_request_delete() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, core AS $$
BEGIN
  PERFORM core.write_change('interaction_request', 'deleted', OLD.niat_id, OLD.sdi_id, 'Interaction request',
    core.interaction_status_label(OLD.status), NULL,
    jsonb_build_object('request_id', OLD.id, 'requested_at', OLD.requested_at, 'interaction_id', OLD.interaction_id));
  RETURN OLD;
END $$;
CREATE TRIGGER interaction_requests_delete_log AFTER DELETE ON core.interaction_requests
  FOR EACH ROW EXECUTE FUNCTION core.log_interaction_request_delete();

CREATE FUNCTION core.log_doubt_ticket_delete() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, core AS $$
BEGIN
  PERFORM core.write_change('doubt_ticket', 'deleted', OLD.niat_id, OLD.sdi_id, 'Doubt ticket',
    '#DSA' || OLD.id || ' · ' || OLD.status, NULL,
    jsonb_build_object('ticket_id', OLD.id, 'hall', OLD.college || ' · ' || OLD.hall, 'topic', OLD.topic, 'raised_at', OLD.raised_at));
  RETURN OLD;
END $$;
CREATE TRIGGER doubt_tickets_delete_log AFTER DELETE ON core.doubt_tickets
  FOR EACH ROW EXECUTE FUNCTION core.log_doubt_ticket_delete();

-- migrate:down
DROP TRIGGER doubt_tickets_delete_log ON core.doubt_tickets;
DROP FUNCTION core.log_doubt_ticket_delete();
DROP TRIGGER interaction_requests_delete_log ON core.interaction_requests;
DROP FUNCTION core.log_interaction_request_delete();
DELETE FROM core.change_log WHERE entity = 'doubt_ticket';
ALTER TABLE core.change_log DROP CONSTRAINT change_log_entity_check;
ALTER TABLE core.change_log ADD CONSTRAINT change_log_entity_check
  CHECK (entity IN ('student_assignment', 'student', 'attendance_student', 'staff_role', 'staff', 'student_account', 'curriculum', 'top_k',
                    'student_clearance', 'interaction_slot', 'interaction_request', 'interaction_feedback', 'interaction_cooldown'));
