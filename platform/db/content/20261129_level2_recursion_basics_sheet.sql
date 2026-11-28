-- Level 2 › Recursion - Basics interaction sheet → Question Bank.
--
-- One block per row of the sheet (1.1, 1.2, 1.3, 2.1, 2.2), its columns as written; questions word for
-- word. As agreed for the earlier sheets: the "Step 0" row is the note at the top of the 1.1 rules, 1.3 is
-- the step added on 2026-11-29, launchpad links are stored as https://. A stray link below the sheet
-- (not in any row) is left out.
--
-- Also: the "Dummy seed" placeholders and old imported questions of Level 2 › Recursion - Basics move to
-- the Level 2 BONUS topic (copied, originals archived, so they can be restored).
--
-- Needs migration 20261127000001_curriculum_blocks and step 1.3. Safe to run again: fixed ids, ON CONFLICT DO NOTHING.
-- The change log records it as an Excel import ("Recursion - Basics interaction sheet") by soumya ranjan sahoo.
--   psql "$WEB_DATABASE_URL" -v ON_ERROR_STOP=1 -f platform/db/content/20261129_level2_recursion_basics_sheet.sql

BEGIN;

SELECT set_config('app.source', 'excel', true),
       set_config('app.source_detail', 'Recursion - Basics interaction sheet', true),
       set_config('app.actor_staff_id', COALESCE((SELECT id::text FROM core.staff WHERE lower(name) = 'soumya ranjan sahoo' LIMIT 1), ''), true),
       set_config('app.actor_name', 'soumya ranjan sahoo', true),
       set_config('app.actor_email', COALESCE((SELECT lower(email::text) FROM core.staff WHERE lower(name) = 'soumya ranjan sahoo' LIMIT 1), ''), true),
       set_config('app.actor_role', 'admin', true);

INSERT INTO core.curriculum_steps (code, label, created_by) VALUES ('1.3', 'Theory: concept explanation & own example', 'soumya ranjan sahoo')
ON CONFLICT (code) DO NOTHING;

-- ---------------------------------------------------------------- blocks (the sheet's rows)

INSERT INTO core.curriculum_blocks (id, level, topic_id, position, step, rating_step, pool_note, ask, hints, revisit, minutes, expectation, created_by)
SELECT b.id, 2, t.id, b.position, b.step, b.rating_step, b.pool_note, b.ask, b.hints, b.revisit, b.minutes, b.expectation, 'soumya ranjan sahoo'
FROM (VALUES
  ('b-l2-rec-11', 1, '1.1', 'Concept & Prerequisites',
   $t$Step 0 · NO theory based knowledge
Here Student is expected to answer all 1.1 questions$t$,
   'Pick any 2 from remaining questions', 'NO hints are given', 'Mandatory to complete this step', '5 - 8mins',
   $t$Here student is expected to answer correctly without hints. In case student dont answer it, pls ask student to revise the basics of stack & continue with next step;
Mark this step as incomplete.$t$),
  ('b-l2-rec-12', 2, '1.2', 'Complexity & Reasoning', '', 'Pick any 1 question', 'NO hints are given', 'Mandatory to complete this step', '2 - 3 mins',
   $t$Student should be able to identify and explain TC & SC and provide the reasoning/proof behind the complexity. This distinguishes memorized complexity from actual understanding.
If not able to do so stop the interaction and ask him to revisit.$t$),
  ('b-l2-rec-13', 3, '1.3', 'Concept Explanation + own testCase / Example', '', 'Pick any 1 question', 'NO hints are given', 'Mandatory to complete this step', '5 mins',
   $t$Here student is expected to cleary explain and draw the recursive tree on paper and should be able to explain the recursive calls flow

If not able to do so stop the interaction and ask him to revisit.$t$),
  ('b-l2-rec-21', 4, '2.1', 'easy - standard question', '', 'pick any 2', 'NO hints are given', 'Mandatory to complete this step', 'each 10-mins',
   $t$Student should solve both the questions according to flow we decided
If not able to do so stop the interaction and ask him to revisit easy - standard questions$t$),
  ('b-l2-rec-22', 5, '2.2', 'easy - tweaked question', '', 'pick any 1', $t$If need, one hint or two hints are given based on student's logic & progress$t$, 'Mandatory to complete this step, depends on student level', '10-15 mins',
   'Student is expected to solve the problem, if not able to solve, explain there itself and move to the next step.')
) AS b(id, position, step, rating_step, pool_note, ask, hints, revisit, minutes, expectation)
JOIN core.curriculum_topics t ON t.level = 2 AND t.name = 'Recursion - Basics'
ON CONFLICT (id) DO NOTHING;

-- ---------------------------------------------------------------- questions (the sheet's pools)

INSERT INTO core.curriculum_questions (id, level, topic, subtopic, step, title, source, url, notes, origin, created_by, block_id, pool_group, position, body)
SELECT q.id, 2, 'Recursion - Basics', NULL, b.step, q.title, '', q.url, '', 'roadmap', 'soumya ranjan sahoo', q.block, '', q.pos, ''
FROM (VALUES
  -- 1.1
  ('l2rec-11-1', 'b-l2-rec-11', 1, '1. What is recursion?', ''),
  ('l2rec-11-2', 'b-l2-rec-11', 2, '2. What is a base case? Why is it required?', ''),
  ('l2rec-11-3', 'b-l2-rec-11', 3, '3. What happens if the base case is missing?', ''),
  ('l2rec-11-4', 'b-l2-rec-11', 4, '4. What is the base case for printing numbers from 1 to N?', ''),
  ('l2rec-11-5', 'b-l2-rec-11', 5, '5. What is the base case for printing numbers from N to 1?', ''),
  ('l2rec-11-6', 'b-l2-rec-11', 6, '6. What are the base cases in a recursive Fibonacci function?', ''),
  ('l2rec-11-7', 'b-l2-rec-11', 7, '7. How does the call stack work when a recursive function is called?', ''),
  ('l2rec-11-8', 'b-l2-rec-11', 8, '8. What causes recursive calls to eventually stop?', ''),
  -- 1.2
  ('l2rec-12-1', 'b-l2-rec-12', 1, '1. What is the time and space complexity of printing numbers from 1 to N using recursion? Why?', ''),
  ('l2rec-12-2', 'b-l2-rec-12', 2, '2. What are the time and space complexities of recursive factorial?', ''),
  ('l2rec-12-3', 'b-l2-rec-12', 3, '3. Why is the recursive Fibonacci solution slower than the recursive factorial solution?', ''),
  ('l2rec-12-4', 'b-l2-rec-12', 4, '4. How many times is factorial() called when calculating factorial(5), including the base case?', ''),
  ('l2rec-12-5', 'b-l2-rec-12', 5, '5. What is the maximum recursion depth when calculating factorial(N)?', ''),
  ('l2rec-12-6', 'b-l2-rec-12', 6, '6. If a recursive function decreases N by 1 in each call, how many calls will it make before reaching the base case?', ''),
  ('l2rec-12-7', 'b-l2-rec-12', 7, $t$7. Why does recursion use extra memory even when we don't use an array?$t$, ''),
  -- 1.3
  ('l2rec-13-1', 'b-l2-rec-13', 1, '1. Explain how recursive factorial works. Draw recursive call tree for a small number, such as 4.', ''),
  ('l2rec-13-2', 'b-l2-rec-13', 2, '2. Explain how recursive Fibonacci works. Draw recursive call tree for fib(4).', ''),
  -- 2.1
  ('l2rec-21-1', 'b-l2-rec-21', 1, 'Climbing Stairs', 'https://learning.ccbp.in/question/600f0a3f-4fbd-481b-814a-419c806f79c3'),
  ('l2rec-21-2', 'b-l2-rec-21', 2, 'Fibonacci Number', 'https://learning.ccbp.in/question/23d12999-bf53-4446-be77-c7c560a5a0a4'),
  ('l2rec-21-3', 'b-l2-rec-21', 3, 'Recursive Number Pattern', 'https://learning.ccbp.in/question/a466ec41-0ed0-412e-9f9c-742e112030ed'),
  ('l2rec-21-4', 'b-l2-rec-21', 4, 'Sum of Factorials of Digits', 'https://learning.ccbp.in/question/d43cec3f-040e-4ab3-9fbe-3d8cfe7dcad2'),
  ('l2rec-21-5', 'b-l2-rec-21', 5, 'Sum of Natural Numbers', 'https://launchpad.ccbp.in/question/f8ac71a8-dc4b-4757-a1e9-8b91039aadb6'),
  -- 2.2
  ('l2rec-22-1', 'b-l2-rec-22', 1, 'Recursive Number Pattern', 'https://launchpad.ccbp.in/question/a466ec41-0ed0-412e-9f9c-742e112030ed'),
  ('l2rec-22-2', 'b-l2-rec-22', 2, 'Nth Fibonacci Number', 'https://launchpad.ccbp.in/question/ba5a8483-d407-43d1-b18d-c3e0acf0f9b8'),
  ('l2rec-22-3', 'b-l2-rec-22', 3, 'Calculate Power using Recursion', 'https://launchpad.ccbp.in/question/60befef4-5cde-4fc3-9064-c2037a561aec'),
  ('l2rec-22-4', 'b-l2-rec-22', 4, 'Sum of Prime Fibonacci Numbers', 'https://launchpad.ccbp.in/question/93c8b9a6-993c-4b1d-b730-ec718a60b88a')
) AS q(id, block, pos, title, url)
JOIN core.curriculum_blocks b ON b.id = q.block
ON CONFLICT (id) DO NOTHING;

-- ---------------------------------------------------------------- BONUS (earlier placeholders and old imports)

INSERT INTO core.curriculum_topics (level, name, position, required, created_by)
SELECT 2, 'BONUS', (SELECT COALESCE(max(position), 0) + 1 FROM core.curriculum_topics WHERE level = 2), false, 'soumya ranjan sahoo'
WHERE NOT EXISTS (SELECT 1 FROM core.curriculum_topics WHERE level = 2 AND lower(name) = 'bonus');

INSERT INTO core.curriculum_questions (id, level, topic, subtopic, step, title, source, url, notes, origin, created_by)
SELECT 'bonus-' || q.id, 2, 'BONUS', NULL, q.step, q.title, q.source, q.url, 'Was in ' || q.topic || COALESCE(' › ' || q.subtopic, ''), 'roadmap', 'soumya ranjan sahoo'
FROM core.curriculum_questions q
WHERE q.level = 2 AND q.topic = 'Recursion - Basics' AND q.created_by IN ('Dummy seed', 'Imported from the Interactions app')
ON CONFLICT (id) DO NOTHING;

UPDATE core.curriculum_questions SET archived = true
WHERE level = 2 AND topic = 'Recursion - Basics' AND created_by IN ('Dummy seed', 'Imported from the Interactions app') AND NOT archived;

COMMIT;
