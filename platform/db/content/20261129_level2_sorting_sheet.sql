-- Level 2 › Sorting interaction sheet → Question Bank.
--
-- One block per row of the sheet (1.1, 1.2, 1.3, 2.1, 2.2, 3.1, 3.2), its columns as written; questions word
-- for word. The sheet's own step numbers are kept (agreed with the curriculum owner): 3.1 is the custom-sort
-- row and 3.2 the sorting-algorithms row, both "medium standard". As for the earlier sheets: the "Step 0" row
-- is the note at the top of the 1.1 rules, 1.3 is the step added on 2026-11-29, links are stored as https://.
-- In-pool notes are kept: 1.2's "custom sort : -> Mandatory" is a heading over its last question, 1.3's
-- "use pen & paper" line is the note above the pool, and 2.1's bubble-sort remark is that question's note.
-- A stray link below the sheet (not in any row) is left out.
--
-- Also: the "Dummy seed" placeholders and old imported questions of Level 2 › Sorting move to the Level 2
-- BONUS topic (copied, originals archived, so they can be restored).
--
-- Needs migration 20261127000001_curriculum_blocks and step 1.3. Safe to run again: fixed ids, ON CONFLICT DO NOTHING.
-- The change log records it as an Excel import ("Sorting interaction sheet") by soumya ranjan sahoo.
--   psql "$WEB_DATABASE_URL" -v ON_ERROR_STOP=1 -f platform/db/content/20261129_level2_sorting_sheet.sql

BEGIN;

SELECT set_config('app.source', 'excel', true),
       set_config('app.source_detail', 'Sorting interaction sheet', true),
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
  ('b-l2-sort-11', 1, '1.1', 'Concept & Prerequisites',
   $t$Step 0 · NO theory based knowledge
Here Student is expected to answer all 1.1 questions
Mandatory to complete this step$t$,
   'Pick 3 questions', 'NO hints are given', 'Mandatory to complete this step', '2-3 min each',
   $t$A student at this level should be able to explain the concept in their own words, not just give definitions.
if not able to do so stop the interaction and ask him to revisit$t$),
  ('b-l2-sort-12', 2, '1.2', 'Complexity & Reasoning', '', 'Pick any 2 question', 'NO hints are given', 'Mandatory to complete this step', '4 min each',
   $t$Student should be able to identify and explain TC & SC and provide the reasoning/proof behind the complexity. This distinguishes memorized complexity from actual understanding.
If not able to do so stop the interaction and ask him to revisit$t$),
  ('b-l2-sort-13', 3, '1.3', 'Concept Explanation/Practical + own testCase / Example', 'For all the questions below ask them to use pen & paper (check Col H)',
   'Pick any 1 question', 'NO hints are given', 'Mandatory to complete this step', '5 min',
   $t$The student is expected to clearly explain how the array changes after each relevant iteration (e.g., after the 1st, 2nd, 3rd iteration, etc., based on the question).

If the student is unable to explain the array changes correctly, stop the interaction and ask the student to revisit the corresponding sorting algorithm before proceeding.$t$),
  ('b-l2-sort-21', 4, '2.1', 'easy - standard question', '', 'pick any 1', 'NO hints are given', 'Mandatory to complete this step', '10 min',
   $t$The student is expected to solve both questions independently, following the flow we have decided for the topic.

If the student is unable to solve either of the questions as per the expected approach, stop the interaction and ask the student to revisit the Easy → Standard questions before proceeding.$t$),
  ('b-l2-sort-22', 5, '2.2', 'easy - tweaked question', '', 'pick any 1', $t$If need, one hint or two hints are given based on student's logic & progress$t$, 'Mandatory to complete this step', '15 min',
   $t$The student should be able to solve the question according to the flow we have decided.

If the student is unable to do so, stop the interaction and ask the student to practice more before proceeding.$t$),
  ('b-l2-sort-31', 6, '3.1', 'custom sort - Standard medium questions', '', 'pick 1', $t$If need, one hint or two hints are given based on student's logic & progress$t$, 'Mandatory to complete this step', '15 min',
   $t$The student should be able to solve the question according to the flow we have decided.

If the student is unable to do so, stop the interaction and ask them to practice more before proceeding.$t$),
  ('b-l2-sort-32', 7, '3.2', 'Sorting - medium standard question', '', 'pick 1', $t$If need, one hint or two hints are given based on student's logic & progress$t$, 'Mandatory to complete this step', '15 min',
   $t$The student should be able to solve the question according to the flow we have decided.

If the student is unable to do so, stop the interaction and ask him to practice more before proceeding.$t$)
) AS b(id, position, step, rating_step, pool_note, ask, hints, revisit, minutes, expectation)
JOIN core.curriculum_topics t ON t.level = 2 AND t.name = 'Sorting'
ON CONFLICT (id) DO NOTHING;

-- ---------------------------------------------------------------- questions (the sheet's pools)

INSERT INTO core.curriculum_questions (id, level, topic, subtopic, step, title, source, url, notes, origin, created_by, block_id, pool_group, position, body)
SELECT q.id, 2, 'Sorting', NULL, b.step, q.title, '', q.url, q.notes, 'roadmap', 'soumya ranjan sahoo', q.block, q.grp, q.pos, ''
FROM (VALUES
  -- 1.1
  ('l2sort-11-1', 'b-l2-sort-11', 1, '', '1.What is sorting?', '', ''),
  ('l2sort-11-2', 'b-l2-sort-11', 2, '', '2.What is a stable sorting algorithm? Give examples.', '', ''),
  ('l2sort-11-3', 'b-l2-sort-11', 3, '', '3.Can an array be sorted without creating another array? What is this called?', '', ''),
  ('l2sort-11-4', 'b-l2-sort-11', 4, '', '4.Explain any standard sorting algorithm — Bubble, Selection, or Insertion Sort.', '', ''),
  ('l2sort-11-6', 'b-l2-sort-11', 5, '', '6.What is Divide & Conquer? Explain with an example using Merge Sort or Quick Sort.', '', ''),
  ('l2sort-11-7', 'b-l2-sort-11', 6, '', '7.What is the difference between Bubble Sort, Selection Sort and Insertion Sort?', '', ''),
  ('l2sort-11-8', 'b-l2-sort-11', 7, '', '8.What is the difference between Merge Sort and Quick Sort?', '', ''),
  ('l2sort-11-9', 'b-l2-sort-11', 8, '', '9. What algo does Sort uses ?(not mandatory)', '', ''),
  -- 1.2
  ('l2sort-12-1', 'b-l2-sort-12', 1, '', '1.What is the best, average, and worst-case time complexity of Bubble Sort? Explain why(worst cases).', '', ''),
  ('l2sort-12-2', 'b-l2-sort-12', 2, '', '2.What is the best, average, and worst-case time complexity of Selection Sort? Why is the best case still O(n²)?', '', ''),
  ('l2sort-12-3', 'b-l2-sort-12', 3, '', '3.What is the best, average, and worst-case time complexity of Insertion Sort? Why does the best case become O(n)?', '', ''),
  ('l2sort-12-4', 'b-l2-sort-12', 4, '', '4.What is the space complexity of Bubble Sort? Why?', '', ''),
  ('l2sort-12-5', 'b-l2-sort-12', 5, '', '5.What is the space complexity of Selection Sort? Why?', '', ''),
  ('l2sort-12-6', 'b-l2-sort-12', 6, '', '6. What is the space complexity of Insertion Sort? Why?', '', ''),
  ('l2sort-12-7', 'b-l2-sort-12', 7, '', '7.A sorting algorithm has one loop that runs N times, and inside it, another loop also runs N times. What is the time complexity of the sorting algorithm?', '', ''),
  ('l2sort-12-8', 'b-l2-sort-12', 8, '', '8. Why is Merge Sort O(n log n) even though merging two arrays takes O(n)?', '', ''),
  ('l2sort-12-9', 'b-l2-sort-12', 9, '', '9.Why does Quick Sort have average O(n log n) but worst-case O(n²)?', '', ''),
  ('l2sort-12-c', 'b-l2-sort-12', 10, 'custom sort : -> Mandatory', 'If a sorting algorithm performs O(n log n) comparisons and each custom comparator takes O(k), what is the overall complexity?', '', ''),
  -- 1.3
  ('l2sort-13-1', 'b-l2-sort-13', 1, '', 'Take your own array of 5 elements and show what happens after one pass of Bubble Sort.', '', ''),
  ('l2sort-13-2', 'b-l2-sort-13', 2, '', 'Create your own array and show the array after the first pass of Selection Sort.', '', ''),
  ('l2sort-13-3', 'b-l2-sort-13', 3, '', 'Create your own array and demonstrate the first 2–3 steps of Insertion Sort.', '', ''),
  -- 2.1
  ('l2sort-21-1', 'b-l2-sort-21', 1, '', 'selection sort', 'https://learning.ccbp.in/question/17b899b3-4269-4e69-8f49-39e7c2cf776e', ''),
  ('l2sort-21-2', 'b-l2-sort-21', 2, '', 'bubble sort', 'https://learning.ccbp.in/question/b941669e-8890-4e25-8747-3b914aa86f10', 'also ask for optimization hint can be given here'),
  ('l2sort-21-3', 'b-l2-sort-21', 3, '', 'insertion sort', 'https://learning.ccbp.in/question/15056c89-8f25-462c-9f5b-f0c488104287', ''),
  ('l2sort-21-4', 'b-l2-sort-21', 4, '', 'Ishika parity swap challenge', 'https://launchpad.ccbp.in/question/6e9e482c-9b49-4ac9-8a18-eab51197b805', ''),
  -- 2.2
  ('l2sort-22-1', 'b-l2-sort-22', 1, '', 'https://leetcode.com/problems/largest-perimeter-triangle/description/', 'https://leetcode.com/problems/largest-perimeter-triangle/description/', ''),
  ('l2sort-22-2', 'b-l2-sort-22', 2, '', 'https://leetcode.com/problems/array-partition/', 'https://leetcode.com/problems/array-partition/', ''),
  ('l2sort-22-3', 'b-l2-sort-22', 3, '', 'https://codeforces.com/problemset/problem/1669/B', 'https://codeforces.com/problemset/problem/1669/B', ''),
  ('l2sort-22-4', 'b-l2-sort-22', 4, '', 'https://codeforces.com/problemset/problem/339/A', 'https://codeforces.com/problemset/problem/339/A', ''),
  -- 3.1 custom sort
  ('l2sort-31-1', 'b-l2-sort-31', 1, '', 'Sort Species by Frequency', 'https://learning.ccbp.in/question/42a7274e-137f-469a-9cc7-c50ddb5c58f3', ''),
  ('l2sort-31-2', 'b-l2-sort-31', 2, '', 'Smallest Concatenated Number', 'https://learning.ccbp.in/question/21070a40-2b12-4d45-b1ab-f0dc13630621', ''),
  ('l2sort-31-3', 'b-l2-sort-31', 3, '', 'Sort Points by Distance from Hub', 'https://learning.ccbp.in/question/971c2b1b-061c-494e-9aef-d8bd86665323', ''),
  ('l2sort-31-4', 'b-l2-sort-31', 4, '', 'Merge intervals', 'https://learning.ccbp.in/question/6b5771ce-c7f0-449a-bda1-f0225458afc1', ''),
  ('l2sort-31-5', 'b-l2-sort-31', 5, '', 'Sort Characters by Frequency', 'https://learning.ccbp.in/question/13aac9c8-fa3f-4753-b02b-669f2f9f1623', ''),
  -- 3.2 sorting algorithms
  ('l2sort-32-1', 'b-l2-sort-32', 1, '', 'Merge sort', 'https://learning.ccbp.in/question/4844ed3a-d138-4409-b939-20fbb3378cf8', ''),
  ('l2sort-32-2', 'b-l2-sort-32', 2, '', 'Count Inversions', 'https://learning.ccbp.in/question/f3dde4ff-0109-42c6-a3c1-dc1538cef1e3', ''),
  ('l2sort-32-3', 'b-l2-sort-32', 3, '', 'Quick Sort', 'https://learning.ccbp.in/question/8bcfb4ac-5661-4afc-bf6b-f4008a5ed2a9', ''),
  ('l2sort-32-4', 'b-l2-sort-32', 4, '', 'Rook Board Balancing', 'https://launchpad.ccbp.in/question/c8646480-eb80-4879-8778-d5d8a06fd538', '')
) AS q(id, block, pos, grp, title, url, notes)
JOIN core.curriculum_blocks b ON b.id = q.block
ON CONFLICT (id) DO NOTHING;

-- ---------------------------------------------------------------- BONUS (earlier placeholders and old imports)

INSERT INTO core.curriculum_topics (level, name, position, required, created_by)
SELECT 2, 'BONUS', (SELECT COALESCE(max(position), 0) + 1 FROM core.curriculum_topics WHERE level = 2), false, 'soumya ranjan sahoo'
WHERE NOT EXISTS (SELECT 1 FROM core.curriculum_topics WHERE level = 2 AND lower(name) = 'bonus');

INSERT INTO core.curriculum_questions (id, level, topic, subtopic, step, title, source, url, notes, origin, created_by)
SELECT 'bonus-' || q.id, 2, 'BONUS', NULL, q.step, q.title, q.source, q.url, 'Was in ' || q.topic || COALESCE(' › ' || q.subtopic, ''), 'roadmap', 'soumya ranjan sahoo'
FROM core.curriculum_questions q
WHERE q.level = 2 AND q.topic = 'Sorting' AND q.created_by IN ('Dummy seed', 'Imported from the Interactions app')
ON CONFLICT (id) DO NOTHING;

UPDATE core.curriculum_questions SET archived = true
WHERE level = 2 AND topic = 'Sorting' AND created_by IN ('Dummy seed', 'Imported from the Interactions app') AND NOT archived;

COMMIT;
