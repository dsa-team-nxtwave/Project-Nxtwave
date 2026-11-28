-- Level 5 › Linked list › Doubly Linked List interaction sheet → Question Bank.
--
-- The sheet numbers its rows 4.1 easy, 4.2 tweeked, 5.1 Medium, 5.2 medium tweeked; as agreed (2026-11-29)
-- they go into a new subtopic "Doubly Linked List" at the app's standard steps 2.1, 2.2, 3.1, 3.2 (the rating
-- label keeps the sheet's word: easy, tweeked, Medium, medium tweeked). Questions word for word; the
-- tweaked pools have no links in the sheet.
--
-- 5.1 Medium says "no questions on launhpad": a block needs a question to show on a subtopic page, so that
-- row is not created here; its rules are the same as the other three rows. Add a question at 3.1 in the app,
-- then "Edit rules".
--
-- Also: the "Dummy seed" placeholders of Level 5 › Linked list move to a Level 5 BONUS topic (copied,
-- originals archived, so they can be restored).
--
-- Needs migration 20261127000001_curriculum_blocks. Safe to run again: fixed ids, ON CONFLICT DO NOTHING.
-- The change log records it as an Excel import ("Doubly Linked List interaction sheet") by soumya ranjan sahoo.
--   psql "$WEB_DATABASE_URL" -v ON_ERROR_STOP=1 -f platform/db/content/20261129_level5_doubly_linked_list_sheet.sql

BEGIN;

SELECT set_config('app.source', 'excel', true),
       set_config('app.source_detail', 'Doubly Linked List interaction sheet', true),
       set_config('app.actor_staff_id', COALESCE((SELECT id::text FROM core.staff WHERE lower(name) = 'soumya ranjan sahoo' LIMIT 1), ''), true),
       set_config('app.actor_name', 'soumya ranjan sahoo', true),
       set_config('app.actor_email', COALESCE((SELECT lower(email::text) FROM core.staff WHERE lower(name) = 'soumya ranjan sahoo' LIMIT 1), ''), true),
       set_config('app.actor_role', 'admin', true);

INSERT INTO core.curriculum_subtopics (topic_id, name, position, created_by)
SELECT t.id, 'Doubly Linked List', 2, 'soumya ranjan sahoo'
FROM core.curriculum_topics t
WHERE t.level = 5 AND t.name = 'Linked list'
  AND NOT EXISTS (SELECT 1 FROM core.curriculum_subtopics x WHERE x.topic_id = t.id AND lower(x.name) = 'doubly linked list');

-- ---------------------------------------------------------------- blocks (the sheet's rows)

INSERT INTO core.curriculum_blocks (id, level, topic_id, position, step, rating_step, pool_note, ask, hints, revisit, minutes, expectation, created_by)
SELECT b.id, 5, t.id, b.position, b.step, b.rating_step, '', 'pick 1',
       $t$If needed, two hint or three hints are given based on student's logic & progress$t$,
       'not mandatory just observe the student approach and correct him if he goes wrong anywhere', '15 min',
       'here students should able to tell the logic, dry run, and write psuedo questions', 'soumya ranjan sahoo'
FROM (VALUES
  ('b-l5-dll-21', 1, '2.1', 'easy'),
  ('b-l5-dll-22', 2, '2.2', 'tweeked'),
  ('b-l5-dll-32', 4, '3.2', 'medium tweeked')
) AS b(id, position, step, rating_step)
JOIN core.curriculum_topics t ON t.level = 5 AND t.name = 'Linked list'
ON CONFLICT (id) DO NOTHING;

-- ---------------------------------------------------------------- questions (the sheet's pools)

INSERT INTO core.curriculum_questions (id, level, topic, subtopic, step, title, source, url, notes, origin, created_by, block_id, pool_group, position, body)
SELECT q.id, 5, 'Linked list', 'Doubly Linked List', b.step, q.title, '', q.url, '', 'roadmap', 'soumya ranjan sahoo', q.block, '', q.pos, ''
FROM (VALUES
  -- 2.1 (sheet 4.1 easy)
  ('l5dll-21-1', 'b-l5-dll-21', 1, 'Convert array to Doubly Linked List', 'https://launchpad.ccbp.in/question/fe7e421f-b7b2-4935-a9b7-0b42be32cd78'),
  ('l5dll-21-2', 'b-l5-dll-21', 2, 'Insert Before Kth node- DLL', 'https://launchpad.ccbp.in/question/4488afaa-6d00-4841-9ab7-8458c488ec05'),
  ('l5dll-21-3', 'b-l5-dll-21', 3, 'Delete Kth node - DLL', 'https://launchpad.ccbp.in/question/7f60a176-c142-462f-b64e-996d5139787d'),
  ('l5dll-21-4', 'b-l5-dll-21', 4, 'Reverse a - DLL', 'https://launchpad.ccbp.in/question/1c6786c5-6a6f-4980-960d-903d8c1f0580'),
  -- 2.2 (sheet 4.2 tweeked)
  ('l5dll-22-1', 'b-l5-dll-22', 1, 'Insertion in a Doubly Linked List', ''),
  ('l5dll-22-2', 'b-l5-dll-22', 2, 'Delete in a Doubly Linked List', ''),
  ('l5dll-22-3', 'b-l5-dll-22', 3, 'Insert at Head,tail', ''),
  ('l5dll-22-4', 'b-l5-dll-22', 4, 'Delete at head, tail', ''),
  -- 3.2 (sheet 5.2 medium tweeked)
  ('l5dll-32-1', 'b-l5-dll-32', 1, 'Flatten a Multilevel Doubly Linked List', ''),
  ('l5dll-32-2', 'b-l5-dll-32', 2, 'Design Front Middle Back Queue', ''),
  ('l5dll-32-3', 'b-l5-dll-32', 3, 'LRU Cache', ''),
  ('l5dll-32-4', 'b-l5-dll-32', 4, 'Design Browser history', '')
) AS q(id, block, pos, title, url)
JOIN core.curriculum_blocks b ON b.id = q.block
ON CONFLICT (id) DO NOTHING;

-- ---------------------------------------------------------------- BONUS (earlier placeholders and old imports)

INSERT INTO core.curriculum_topics (level, name, position, required, created_by)
SELECT 5, 'BONUS', (SELECT COALESCE(max(position), 0) + 1 FROM core.curriculum_topics WHERE level = 5), false, 'soumya ranjan sahoo'
WHERE NOT EXISTS (SELECT 1 FROM core.curriculum_topics WHERE level = 5 AND lower(name) = 'bonus');

INSERT INTO core.curriculum_questions (id, level, topic, subtopic, step, title, source, url, notes, origin, created_by)
SELECT 'bonus-' || q.id, 5, 'BONUS', NULL, q.step, q.title, q.source, q.url, 'Was in ' || q.topic || COALESCE(' › ' || q.subtopic, ''), 'roadmap', 'soumya ranjan sahoo'
FROM core.curriculum_questions q
WHERE q.level = 5 AND q.topic = 'Linked list' AND q.created_by IN ('Dummy seed', 'Imported from the Interactions app')
ON CONFLICT (id) DO NOTHING;

UPDATE core.curriculum_questions SET archived = true
WHERE level = 5 AND topic = 'Linked list' AND created_by IN ('Dummy seed', 'Imported from the Interactions app') AND NOT archived;

COMMIT;
