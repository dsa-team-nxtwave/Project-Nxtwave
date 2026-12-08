/*

Author : soumya ranjan sahoo
Date : 08 Dec 2026
@ Nxtwave

*/

-- migrate:up
-- Extra access to one page for one person, beyond what their role gives (the role rules stay in
-- platform/web/common/lib/nav.ts). First use: Instructor Status is for Super Admins and Senior Instructors,
-- plus whoever is listed here (Jashwanth Dandu, an Admin). Only adds a table and one row.

CREATE TABLE core.page_access (
  staff_id    bigint NOT NULL REFERENCES core.staff (id) ON DELETE CASCADE,
  page        text NOT NULL CHECK (page IN ('instructor_status')),
  granted_by  text NOT NULL DEFAULT '',
  granted_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (staff_id, page)
);

INSERT INTO core.page_access (staff_id, page, granted_by)
SELECT s.id, 'instructor_status', 'soumya ranjan sahoo'
FROM core.staff s
WHERE lower(s.email) = 'jashwanth.dandu@nxtwave.co.in' AND s.active
ON CONFLICT DO NOTHING;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'web_svc') THEN
    GRANT SELECT ON core.page_access TO web_svc;
  END IF;
END $$;

-- migrate:down
DROP TABLE core.page_access;
