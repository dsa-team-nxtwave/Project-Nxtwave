/*

Author : Rajveer Sharma
Date : 02 Dec 2026
@ Nxtwave

*/

-- Hall sheet → core.hall_staff: who gets each hall's doubt tickets (instructors and support instructors).
-- CDU halls run 9:30–12:30, BITS halls 13:30–16:30. Names from the sheet, matched to staff accounts
-- ("Gaurav - 26" → Gaurav Kumar (Gaurav 26), "Sanuth" → Mettu Sai Sanuth Reddy, "Soumya" → soumya
-- ranjan sahoo, "Rajveer Sharma" → the instructor account, "Ranith" / "ranit" → Ranit Ray …).
-- Not added: Anil Kumar (BITS Hall 8, support) has no staff account yet.
--
-- Needs migration 20261205000001_doubt_tickets. Safe to run again (ON CONFLICT DO NOTHING); fails if a
-- name below doesn't match exactly one active staff account, so nothing is half-added.
--   psql "$WEB_DATABASE_URL" -v ON_ERROR_STOP=1 -f platform/db/content/20261205_hall_staff.sql

BEGIN;

CREATE TEMP TABLE sheet (college text, hall text, name text, kind text) ON COMMIT DROP;
INSERT INTO sheet VALUES
  -- CDU (9:30–12:30)
  ('CDU', 'Hall 3', 'Ashutosh Rana', 'instructor'), ('CDU', 'Hall 3', 'Umesh', 'instructor'), ('CDU', 'Hall 3', 'Vikram Singh Gurjar', 'instructor'),
  ('CDU', 'Hall 3', 'Piyush Sharma', 'support'), ('CDU', 'Hall 3', 'Vaibhav Verma', 'support'), ('CDU', 'Hall 3', 'Lakshay Singh', 'support'),
  ('CDU', 'Hall 3', 'Pundrik Shayta', 'support'), ('CDU', 'Hall 3', 'Ashwin Satish', 'support'),
  ('CDU', 'Hall 4', 'Gyanendra Mani', 'instructor'), ('CDU', 'Hall 4', 'Shivam Kumar', 'instructor'), ('CDU', 'Hall 4', 'Paras Mer', 'instructor'),
  ('CDU', 'Hall 4', 'Sudhanva B R', 'support'), ('CDU', 'Hall 4', 'Deep Sharma', 'support'), ('CDU', 'Hall 4', 'Ashish Kumar Singh', 'support'),
  ('CDU', 'Hall 4', 'Ravindra Bhinchar', 'support'),
  ('CDU', 'Hall 10', 'soumya ranjan sahoo', 'instructor'), ('CDU', 'Hall 10', 'Sumeet Sharma', 'instructor'), ('CDU', 'Hall 10', 'Vikash Kumar Gautam', 'instructor'),
  ('CDU', 'Hall 10', 'Ayush Kumar', 'instructor'),
  ('CDU', 'Hall 10', 'Ayaan Khan', 'support'), ('CDU', 'Hall 10', 'Balasaheb Lokre', 'support'), ('CDU', 'Hall 10', 'Vallepu Rohith', 'support'),
  ('CDU', 'Hall 10', 'Akash Kumar Karn', 'support'), ('CDU', 'Hall 10', 'Jasvinder Chaudhary', 'support'),
  ('CDU', 'Hall 6', 'Gaurav Kumar (Gaurav 26)', 'instructor'), ('CDU', 'Hall 6', 'Keshav Soni', 'instructor'), ('CDU', 'Hall 6', 'Utsav Mishra', 'instructor'),
  ('CDU', 'Hall 6', 'Thoma Varkala', 'instructor'),
  ('CDU', 'Hall 6', 'Mohammad Kaif Nazir', 'support'), ('CDU', 'Hall 6', 'Sreeram Reddy Gongal', 'support'), ('CDU', 'Hall 6', 'Khushal Yadav', 'support'),
  ('CDU', 'Hall 6', 'Santoon Kumar Panda', 'support'), ('CDU', 'Hall 6', 'Narendra Kumar Bind', 'support'), ('CDU', 'Hall 6', 'Aryan Srivastava', 'support'),
  ('CDU', 'Hall 5', 'Mettu Sai Sanuth Reddy', 'instructor'), ('CDU', 'Hall 5', 'Jai Kishan', 'instructor'), ('CDU', 'Hall 5', 'Abhinav Sharma', 'instructor'),
  ('CDU', 'Hall 5', 'Nitesh Kumar Kumawat', 'support'), ('CDU', 'Hall 5', 'Lomesh Patil', 'support'), ('CDU', 'Hall 5', 'Ashutosh Singh', 'support'),
  ('CDU', 'Hall 5', 'Rajveer sharma', 'support'),
  ('CDU', 'Cabin 1', 'Ranit Ray', 'instructor'),
  -- BITS (13:30–16:30)
  ('BITS', 'Hall 1', 'Paras Mer', 'instructor'), ('BITS', 'Hall 1', 'Piyush Sharma', 'instructor'), ('BITS', 'Hall 1', 'Sudhanva B R', 'instructor'),
  ('BITS', 'Hall 1', 'Santoon Kumar Panda', 'instructor'), ('BITS', 'Hall 1', 'Ashutosh Singh', 'instructor'),
  ('BITS', 'Hall 1', 'Mettu Sai Sanuth Reddy', 'support'),
  ('BITS', 'Hall 9', 'Deep Sharma', 'instructor'), ('BITS', 'Hall 9', 'Vaibhav Verma', 'instructor'), ('BITS', 'Hall 9', 'Ayaan Khan', 'instructor'),
  ('BITS', 'Hall 9', 'Aryan Srivastava', 'instructor'), ('BITS', 'Hall 9', 'Lomesh Patil', 'instructor'),
  ('BITS', 'Hall 9', 'Vikram Singh Gurjar', 'support'),
  ('BITS', 'Hall 2', 'Lakshay Singh', 'instructor'), ('BITS', 'Hall 2', 'Ranit Ray', 'instructor'), ('BITS', 'Hall 2', 'Vallepu Rohith', 'instructor'),
  ('BITS', 'Hall 2', 'Jasvinder Chaudhary', 'instructor'),
  ('BITS', 'Hall 2', 'Keshav Soni', 'support'),
  ('BITS', 'Hall 14', 'Nitesh Kumar Kumawat', 'instructor'), ('BITS', 'Hall 14', 'Ashish Kumar Singh', 'instructor'), ('BITS', 'Hall 14', 'Utsav Mishra', 'instructor'),
  ('BITS', 'Hall 14', 'Rajveer sharma', 'instructor'),
  ('BITS', 'Hall 14', 'Jai Kishan', 'support'), ('BITS', 'Hall 14', 'Ayush Kumar', 'support'), ('BITS', 'Hall 14', 'Umesh', 'support'),
  ('BITS', 'Hall 7', 'Mohammad Kaif Nazir', 'instructor'), ('BITS', 'Hall 7', 'Ashwin Satish', 'instructor'), ('BITS', 'Hall 7', 'Pundrik Shayta', 'instructor'),
  ('BITS', 'Hall 7', 'Sumeet Sharma', 'support'),
  ('BITS', 'Hall 8', 'Akash Kumar Karn', 'instructor'), ('BITS', 'Hall 8', 'Balasaheb Lokre', 'instructor'), ('BITS', 'Hall 8', 'Narendra Kumar Bind', 'instructor'),
  ('BITS', 'Hall 8', 'Ashutosh Rana', 'support'), ('BITS', 'Hall 8', 'Shivam Kumar', 'support'),
  ('BITS', 'Hall 15', 'Sreeram Reddy Gongal', 'instructor'), ('BITS', 'Hall 15', 'Khushal Yadav', 'instructor'), ('BITS', 'Hall 15', 'Ravindra Bhinchar', 'instructor'),
  ('BITS', 'Hall 15', 'Vikash Kumar Gautam', 'support'),
  ('BITS', 'Hall 13', 'Konda Harika', 'instructor'), ('BITS', 'Hall 13', 'Aniket Jaiswal', 'instructor'),
  ('BITS', 'Hall 13', 'Thoma Varkala', 'support'), ('BITS', 'Hall 13', 'Gyanendra Mani', 'support'), ('BITS', 'Hall 13', 'Gaurav Kumar (Gaurav 26)', 'support');

-- Every name must be exactly one active staff account.
DO $$
DECLARE bad text;
BEGIN
  SELECT string_agg(DISTINCT s.name, ', ') INTO bad FROM sheet s
  WHERE (SELECT count(*) FROM core.staff st WHERE st.name = s.name AND st.active AND st.deleted_at IS NULL) <> 1;
  IF bad IS NOT NULL THEN RAISE EXCEPTION 'No single active staff account for: %', bad; END IF;
END $$;

INSERT INTO core.hall_staff (college, hall, staff_id, kind, added_by)
SELECT s.college, s.hall, st.id, s.kind, 'Hall sheet (02 Dec 2026)'
FROM sheet s JOIN core.staff st ON st.name = s.name AND st.active AND st.deleted_at IS NULL
ON CONFLICT (college, hall, staff_id) DO NOTHING;

COMMIT;
