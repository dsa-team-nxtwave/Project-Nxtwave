-- Level 4 › Stack & Queues › Queue interaction sheet → Question Bank.
--
-- One block per row of the sheet, its columns as written; questions word for word. The sheet's Step 1 row
-- ("Already Covered in STL { Basic Queues }") has no questions: it is the note at the top of the 2.1 rules.
-- The second "3.1" row is the "medium tweaked" row, so it is step 3.2 (its rating label keeps the sheet's
-- text without the number). In 2.1, "Priority queue" is a heading inside the pool. Questions go into a new
-- subtopic "Queue" of Stack & Queues, so a Stack sheet can sit beside it. Links stored as written.
--
-- Also: the "Dummy seed" placeholders of Level 4 › Stack & Queues move to the Level 4 BONUS topic (copied,
-- originals archived, so they can be restored).
--
-- Needs migration 20261127000001_curriculum_blocks. Safe to run again: fixed ids, ON CONFLICT DO NOTHING.
-- The change log records it as an Excel import ("Queue interaction sheet") by soumya ranjan sahoo.
--   psql "$WEB_DATABASE_URL" -v ON_ERROR_STOP=1 -f platform/db/content/20261129_level4_queue_sheet.sql

BEGIN;

SELECT set_config('app.source', 'excel', true),
       set_config('app.source_detail', 'Queue interaction sheet', true),
       set_config('app.actor_staff_id', COALESCE((SELECT id::text FROM core.staff WHERE lower(name) = 'soumya ranjan sahoo' LIMIT 1), ''), true),
       set_config('app.actor_name', 'soumya ranjan sahoo', true),
       set_config('app.actor_email', COALESCE((SELECT lower(email::text) FROM core.staff WHERE lower(name) = 'soumya ranjan sahoo' LIMIT 1), ''), true),
       set_config('app.actor_role', 'admin', true);

INSERT INTO core.curriculum_subtopics (topic_id, name, position, created_by)
SELECT t.id, 'Queue', 1, 'soumya ranjan sahoo'
FROM core.curriculum_topics t
WHERE t.level = 4 AND t.name = 'Stack & Queues'
  AND NOT EXISTS (SELECT 1 FROM core.curriculum_subtopics x WHERE x.topic_id = t.id AND lower(x.name) = 'queue');

-- ---------------------------------------------------------------- blocks (the sheet's rows)

INSERT INTO core.curriculum_blocks (id, level, topic_id, position, step, rating_step, pool_note, ask, hints, revisit, minutes, expectation, created_by)
SELECT b.id, 4, t.id, b.position, b.step, b.rating_step, b.pool_note, b.ask, b.hints, b.revisit, b.minutes, b.expectation, 'soumya ranjan sahoo'
FROM (VALUES
  ('b-l4-que-21', 1, '2.1', 'easy standard question', 'Step 1 · Already Covered in STL { Basic Queues }',
   'pick any 2', '2-4 Hints', 'Mandatory to complete this step', '60 min', 'Full flow as above.'),
  ('b-l4-que-22', 2, '2.2', 'easy tweaked question', '',
   'pick any 1 (instructor may pick 1 more if not confident)', '4-5 Hints', 'Mandatory to complete this step', '45 min',
   $t$They should be able to identify when a Queue is the right data structure, maintain the correct FIFO order, and handle front/rear properly.

They should be able to combine Queue operations with basic logic, simulation, and simple data structures when required.

They should also be able to explain their approach, handle edge cases, and determine the time and space complexity of their solution.$t$),
  ('b-l4-que-31', 3, '3.1', 'medium standard question', '',
   'pick any 1 (instructor may pick 1 more if not confident)', '2-3 Hint Per Question', 'Mandatory to complete this step', '50 min',
   'Must choose between queue / deque / priority_queue deliberately and justify it.'),
  ('b-l4-que-32', 4, '3.2', 'medium tweaked standard question', '',
   'pick any 1 (instructor may pick 1 more if not confident)', '2-3 Hint Per Question', 'NOT mandatory', '50 min',
   'Must choose between queue / deque / priority_queue deliberately and justify it.'),
  ('b-l4-que-41', 5, '4.1', 'hard question', '',
   'Pick 1', '2-3 Hints', 'NOT mandatory', '60 min',
   'Strongest signal: stores indices rather than values in the deque so the window boundary can be checked.')
) AS b(id, position, step, rating_step, pool_note, ask, hints, revisit, minutes, expectation)
JOIN core.curriculum_topics t ON t.level = 4 AND t.name = 'Stack & Queues'
ON CONFLICT (id) DO NOTHING;

-- ---------------------------------------------------------------- questions (the sheet's pools)

INSERT INTO core.curriculum_questions (id, level, topic, subtopic, step, title, source, url, notes, origin, created_by, block_id, pool_group, position, body)
SELECT q.id, 4, 'Stack & Queues', 'Queue', b.step, q.title, '', q.url, '', 'roadmap', 'soumya ranjan sahoo', q.block, q.grp, q.pos, ''
FROM (VALUES
  -- 2.1
  ('l4que-21-1', 'b-l4-que-21', '', 1, 'Queue implenentaion using array', 'https://launchpad.ccbp.in/question/11208196-11e6-445c-91ad-9f63408ab452/'),
  ('l4que-21-2', 'b-l4-que-21', '', 2, 'Queue operation', 'https://launchpad.ccbp.in/question/57e1254c-1da1-45b6-b5ba-d7656088fecc'),
  ('l4que-21-3', 'b-l4-que-21', '', 3, 'Queue Reversal', 'https://launchpad.ccbp.in/question/9082d7a8-afe3-452a-ab3d-dfdac5cde02b'),
  ('l4que-21-4', 'b-l4-que-21', '', 4, 'Queue using two stacks', 'https://launchpad.ccbp.in/question/570dbd7e-7d12-46e4-8469-fc3f9c4a897a'),
  ('l4que-21-5', 'b-l4-que-21', '', 5, 'Monk and Power of Time', 'https://www.hackerearth.com/practice/data-structures/arrays/1-d/practice-problems/algorithm/monk-and-power-of-time/'),
  ('l4que-21-6', 'b-l4-que-21', '', 6, 'Queueez', 'https://www.spoj.com/problems/QUEUEEZ/'),
  ('l4que-21-7', 'b-l4-que-21', 'Priority queue', 7, 'Take gifts from largest pile', 'https://leetcode.com/problems/take-gifts-from-the-richest-pile/description/'),
  ('l4que-21-8', 'b-l4-que-21', 'Priority queue', 8, 'Stone weight', 'https://leetcode.com/problems/last-stone-weight/description/'),
  -- 2.2
  ('l4que-22-1', 'b-l4-que-22', '', 1, 'Realtive ranks', 'https://leetcode.com/problems/relative-ranks/description/'),
  ('l4que-22-2', 'b-l4-que-22', '', 2, 'Time Needed to Buy Tickets', 'https://leetcode.com/problems/time-needed-to-buy-tickets/'),
  ('l4que-22-3', 'b-l4-que-22', '', 3, 'Number of Students Unable to Eat Lunch', 'https://leetcode.com/problems/number-of-students-unable-to-eat-lunch'),
  ('l4que-22-4', 'b-l4-que-22', '', 4, 'Number of Recent Calls', 'https://leetcode.com/problems/number-of-recent-calls/'),
  -- 3.1
  ('l4que-31-1', 'b-l4-que-31', '', 1, 'K largest in array', 'https://leetcode.com/problems/kth-largest-element-in-an-array/description/'),
  ('l4que-31-2', 'b-l4-que-31', '', 2, 'Reveal Cards In Increasing Order', 'https://leetcode.com/problems/reveal-cards-in-increasing-order/'),
  ('l4que-31-3', 'b-l4-que-31', '', 3, 'First Neg', 'https://www.geeksforgeeks.org/problems/first-negative-integer-in-every-window-of-size-k3345/1'),
  ('l4que-31-4', 'b-l4-que-31', '', 4, 'Circular queue', 'https://leetcode.com/problems/design-circular-queue/description/'),
  ('l4que-31-5', 'b-l4-que-31', '', 5, 'First Negative in Windows of Size K', ''),
  -- 3.2
  ('l4que-32-1', 'b-l4-que-32', '', 1, 'Kth largest in array', 'https://leetcode.com/problems/kth-largest-element-in-an-array/description/'),
  ('l4que-32-2', 'b-l4-que-32', '', 2, 'Sort by freq', 'https://leetcode.com/problems/sort-characters-by-frequency/description/'),
  ('l4que-32-3', 'b-l4-que-32', '', 3, 'Top K Frequent', 'https://leetcode.com/problems/top-k-frequent-elements/description/'),
  -- 4.1
  ('l4que-41-1', 'b-l4-que-41', '', 1, '1. Sliding Window Maximum - LeetCode Hard', 'https://leetcode.com/problems/sliding-window-maximum/'),
  ('l4que-41-2', 'b-l4-que-41', '', 2, '2. Shortest Subarray with Sum at Least K - LeetCode Hard', 'https://leetcode.com/problems/shortest-subarray-with-sum-at-least-k/'),
  ('l4que-41-3', 'b-l4-que-41', '', 3, '3. Design Hit Counter', 'https://leetcode.ca/2016-11-26-362-Design-Hit-Counter/'),
  ('l4que-41-4', 'b-l4-que-41', '', 4, '3. Constrained Subsequence Sum - LeetCode Hard', 'https://leetcode.com/problems/constrained-subsequence-sum/')
) AS q(id, block, grp, pos, title, url)
JOIN core.curriculum_blocks b ON b.id = q.block
ON CONFLICT (id) DO NOTHING;

-- ---------------------------------------------------------------- BONUS (earlier placeholders and old imports)

INSERT INTO core.curriculum_topics (level, name, position, required, created_by)
SELECT 4, 'BONUS', (SELECT COALESCE(max(position), 0) + 1 FROM core.curriculum_topics WHERE level = 4), false, 'soumya ranjan sahoo'
WHERE NOT EXISTS (SELECT 1 FROM core.curriculum_topics WHERE level = 4 AND lower(name) = 'bonus');

INSERT INTO core.curriculum_questions (id, level, topic, subtopic, step, title, source, url, notes, origin, created_by)
SELECT 'bonus-' || q.id, 4, 'BONUS', NULL, q.step, q.title, q.source, q.url, 'Was in ' || q.topic || COALESCE(' › ' || q.subtopic, ''), 'roadmap', 'soumya ranjan sahoo'
FROM core.curriculum_questions q
WHERE q.level = 4 AND q.topic = 'Stack & Queues' AND q.created_by IN ('Dummy seed', 'Imported from the Interactions app')
ON CONFLICT (id) DO NOTHING;

UPDATE core.curriculum_questions SET archived = true
WHERE level = 4 AND topic = 'Stack & Queues' AND created_by IN ('Dummy seed', 'Imported from the Interactions app') AND NOT archived;

COMMIT;
