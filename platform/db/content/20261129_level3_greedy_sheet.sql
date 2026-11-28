-- Level 3 › Greedy Algorithms interaction sheet → Question Bank.
--
-- One block per row of the sheet (1.1, 1.2, 1.3, 2.1, 2.2, 3.1, 3.2 — the sheet already uses the app's steps),
-- its columns as written; questions word for word. As for the earlier sheets: the "Step 0" row is the note
-- at the top of the 1.1 rules, links are stored as https://.
--
-- Also: the "Dummy seed" placeholders of Level 3 › Greedy Algorithms move to the Level 3 BONUS topic
-- (copied, originals archived, so they can be restored).
--
-- Needs migration 20261127000001_curriculum_blocks and step 1.3. Safe to run again: fixed ids, ON CONFLICT DO NOTHING.
-- The change log records it as an Excel import ("Greedy Algorithms interaction sheet") by soumya ranjan sahoo.
--   psql "$WEB_DATABASE_URL" -v ON_ERROR_STOP=1 -f platform/db/content/20261129_level3_greedy_sheet.sql

BEGIN;

SELECT set_config('app.source', 'excel', true),
       set_config('app.source_detail', 'Greedy Algorithms interaction sheet', true),
       set_config('app.actor_staff_id', COALESCE((SELECT id::text FROM core.staff WHERE lower(name) = 'soumya ranjan sahoo' LIMIT 1), ''), true),
       set_config('app.actor_name', 'soumya ranjan sahoo', true),
       set_config('app.actor_email', COALESCE((SELECT lower(email::text) FROM core.staff WHERE lower(name) = 'soumya ranjan sahoo' LIMIT 1), ''), true),
       set_config('app.actor_role', 'admin', true);

INSERT INTO core.curriculum_steps (code, label, created_by) VALUES ('1.3', 'Theory: concept explanation & own example', 'soumya ranjan sahoo')
ON CONFLICT (code) DO NOTHING;

-- ---------------------------------------------------------------- blocks (the sheet's rows)

INSERT INTO core.curriculum_blocks (id, level, topic_id, position, step, rating_step, pool_note, ask, hints, revisit, minutes, expectation, created_by)
SELECT b.id, 3, t.id, b.position, b.step, b.rating_step, b.pool_note, b.ask, b.hints, b.revisit, b.minutes, b.expectation, 'soumya ranjan sahoo'
FROM (VALUES
  ('b-l3-gr-11', 1, '1.1', 'Concept & Prerequisites',
   $t$Step 0 · NO theory based knowledge
Here Student is expected to answer all 1.1 questions
Mandatory to complete this step$t$,
   'Pick 3 questions', 'NO hints are given', 'Mandatory to complete this step', '8 min',
   'A student at this level should be able to explain the concept in their own words, not just give definitions.'),
  ('b-l3-gr-12', 2, '1.2', 'Complexity & Reasoning', '', 'Pick any 2 question', 'NO hints are given', 'Mandatory to complete this step', '5 min',
   'Student should be able to identify and explain TC & SC and provide the reasoning/proof behind the complexity. This distinguishes memorized complexity from actual understanding.'),
  ('b-l3-gr-13', 3, '1.3', 'Concept Explanation + own testCase / Example', '', 'Pick any 1 question', 'NO hints are given', 'Mandatory to complete this step', '5 min',
   'The student is expected to state the definition of the concept clearly and then explain it using their own example. For example, for the lower bound function, the student should define lower bound and then take an example such as [1, 2, 3, 3, 4, 5] with target 3, and explain which index the lower bound returns and why. using pen & paper'),
  ('b-l3-gr-21', 4, '2.1', 'easy - standard question', '', 'pick any 1', 'NO hints are given', 'Mandatory to complete this step', '15 min',
   $t$Student should solve both the questions according to flow we decided
If not able to do so stop the interaction and ask him to revisit easy - standard questions$t$),
  ('b-l3-gr-22', 5, '2.2', 'easy - tweeked question', '', 'pick any 1', $t$If need, one hint or two hints are given based on student's logic & progress$t$, 'Mandatory to complete this step', '15 min',
   $t$Student should solve the question according to flow we decided
If not able to do so stop the interaction and ask him to revisit easy - tweak questions$t$),
  ('b-l3-gr-31', 6, '3.1', 'medium standard question', '', 'pick any 1', 'NO hints are given', 'Mandatory to complete this step', '20 min',
   $t$Student should solve the question according to flow we decided
If not able to do so stop the interaction and ask him to revisit 1D - medium - standard questions$t$),
  ('b-l3-gr-32', 7, '3.2', 'medium tweeked question', '', 'pick any 1', $t$If need, one hint or two hints are given based on student's logic & progress$t$,
   $t$NOT mandatory to answer this Question, can proceed to next step even if the student didnt answer
after the interaction ask the student to try solving that question before moving to next topic/subtopic$t$, '20 min',
   $t$Student should solve the question according to flow we decided
If not able to come with an approach after 10 min or if you think student is taking more time  - (suggest student to solve that question after the interaction)  move to  next step (4.1)$t$)
) AS b(id, position, step, rating_step, pool_note, ask, hints, revisit, minutes, expectation)
JOIN core.curriculum_topics t ON t.level = 3 AND t.name = 'Greedy Algorithms'
ON CONFLICT (id) DO NOTHING;

-- ---------------------------------------------------------------- questions (the sheet's pools)

INSERT INTO core.curriculum_questions (id, level, topic, subtopic, step, title, source, url, notes, origin, created_by, block_id, pool_group, position, body)
SELECT q.id, 3, 'Greedy Algorithms', NULL, b.step, q.title, '', q.url, '', 'roadmap', 'soumya ranjan sahoo', q.block, '', q.pos, ''
FROM (VALUES
  -- 1.1
  ('l3gr-11-1', 'b-l3-gr-11', 1, '1. What is a Greedy Algorithm?', ''),
  ('l3gr-11-2', 'b-l3-gr-11', 2, '2. What is a greedy choice? How does an algorithm decide which option to choose at each step?', ''),
  ('l3gr-11-3', 'b-l3-gr-11', 3, '3. What does it mean to make a locally optimal choice? Explain with an example.', ''),
  ('l3gr-11-4', 'b-l3-gr-11', 4, '4. Does a locally optimal choice always produce a globally optimal solution? Why or why not?', ''),
  ('l3gr-11-5', 'b-l3-gr-11', 5, '5. What are the two important properties of a Greedy Algorithm? Explain the greedy-choice property and optimal substructure.', ''),
  ('l3gr-11-6', 'b-l3-gr-11', 6, '6. How is a Greedy Algorithm different from a Brute Force approach?', ''),
  ('l3gr-11-7', 'b-l3-gr-11', 7, '7. Why is sorting often useful in Greedy Algorithm problems?', ''),
  ('l3gr-11-8', 'b-l3-gr-11', 8, '8. When should we use ascending order and when should we use descending order in Greedy problems?', ''),
  -- 1.2
  ('l3gr-12-1', 'b-l3-gr-12', 1, '1. What is the time complexity of a greedy solution that first sorts an array and then scans it once?', ''),
  ('l3gr-12-2', 'b-l3-gr-12', 2, '2. Why does sorting usually take O(n log n)?', ''),
  ('l3gr-12-3', 'b-l3-gr-12', 3, '3. What is the time complexity if the solution only scans the array once?', ''),
  ('l3gr-12-4', 'b-l3-gr-12', 4, '4. If a greedy solution sorts and then uses two nested loops, what additional complexity may arise?', ''),
  ('l3gr-12-5', 'b-l3-gr-12', 5, '5. What is the auxiliary space complexity, and how can sorting affect it?', ''),
  ('l3gr-12-6', 'b-l3-gr-12', 6, '6. For n = 100,000, which is generally more scalable: O(n) or O(n log n), and why?', ''),
  ('l3gr-12-7', 'b-l3-gr-12', 7, '7. Why should the complexity of the whole algorithm include preprocessing such as sorting?', ''),
  -- 1.3
  ('l3gr-13-1', 'b-l3-gr-13', 1, '1. Explain a greedy strategy using a small example of your choice.', ''),
  ('l3gr-13-2', 'b-l3-gr-13', 2, '2. Take a list of prices and a budget; explain how you would choose the maximum number of affordable items.', ''),
  ('l3gr-13-3', 'b-l3-gr-13', 3, '3. Give an example where choosing the largest available value first works.', ''),
  ('l3gr-13-4', 'b-l3-gr-13', 4, '4. Give an example where a locally optimal choice can fail to give the global optimum.', ''),
  ('l3gr-13-5', 'b-l3-gr-13', 5, '5. For a sorted array, explain why checking adjacent values can help solve a greedy problem.', ''),
  ('l3gr-13-6', 'b-l3-gr-13', 6, '6. Walk through your approach using pen and paper and state the invariant you maintain.', ''),
  -- 2.1
  ('l3gr-21-1', 'b-l3-gr-21', 1, 'Assign Cookies', 'https://learning.ccbp.in/question/6b68d500-ffb5-4df5-a747-e97c1167ccc0'),
  ('l3gr-21-2', 'b-l3-gr-21', 2, 'Movie Ticket Counter', 'https://learning.ccbp.in/question/2212256e-e1dd-4acd-9eb7-6ba3b0d3b00f'),
  ('l3gr-21-3', 'b-l3-gr-21', 3, 'Conference Room Booking', 'https://learning.ccbp.in/question/1caa1e2a-f73e-4ba8-a82e-ae50a987eeb5'),
  ('l3gr-21-4', 'b-l3-gr-21', 4, 'Insert Interval', 'https://launchpad.ccbp.in/question/4eab359e-f673-4e6e-b3eb-b63e7ffaca0b'),
  -- 2.2
  ('l3gr-22-1', 'b-l3-gr-22', 1, 'Best Time to Buy and Sell Stock', 'https://leetcode.com/problems/best-time-to-buy-and-sell-stock/description/'),
  ('l3gr-22-2', 'b-l3-gr-22', 2, 'Can Place Flowers', 'https://leetcode.com/problems/can-place-flowers/description/'),
  ('l3gr-22-3', 'b-l3-gr-22', 3, 'Maximize Sum Of Array After K Negations', 'https://leetcode.com/problems/maximize-sum-of-array-after-k-negations/description/'),
  -- 3.1
  ('l3gr-31-1', 'b-l3-gr-31', 1, 'Jump game', 'https://launchpad.ccbp.in/course?c_id=19dc638e-41e6-4ea6-bb56-a9769b9ce991&q_id=512c90e4-2f04-4a4f-a880-6839af7ff2a8&s_id=b138a87d-7d30-4e28-993d-287d275f785f&t_id=c0834aca-8475-40fb-83e1-b04fe425dead'),
  ('l3gr-31-2', 'b-l3-gr-31', 2, 'Jump Game-II', 'https://launchpad.ccbp.in/question/8400fd25-d773-4b58-86ea-f30be1fcc2e9'),
  ('l3gr-31-3', 'b-l3-gr-31', 3, 'non overlapping intervals', 'https://launchpad.ccbp.in/course?c_id=19dc638e-41e6-4ea6-bb56-a9769b9ce991&q_id=fa311d17-4723-4773-ba8c-065a95ca296b&s_id=80d5d005-8804-4040-8054-29f14f1632f2&t_id=c0834aca-8475-40fb-83e1-b04fe425dead'),
  ('l3gr-31-4', 'b-l3-gr-31', 4, 'shortest job first', 'https://launchpad.ccbp.in/course?c_id=19dc638e-41e6-4ea6-bb56-a9769b9ce991&q_id=7b8ee573-3fa1-4c50-988e-b03822a23546&s_id=80d5d005-8804-4040-8054-29f14f1632f2&t_id=c0834aca-8475-40fb-83e1-b04fe425dead'),
  ('l3gr-31-5', 'b-l3-gr-31', 5, 'platform sceduling', 'https://launchpad.ccbp.in/course?c_id=19dc638e-41e6-4ea6-bb56-a9769b9ce991&q_id=7f6fcee9-b10a-46b1-94c4-83d5af2fb9a0&s_id=80d5d005-8804-4040-8054-29f14f1632f2&t_id=c0834aca-8475-40fb-83e1-b04fe425dead'),
  -- 3.2
  ('l3gr-32-1', 'b-l3-gr-32', 1, 'Minimum Number of Arrows to Burst Balloons', 'https://leetcode.com/problems/minimum-number-of-arrows-to-burst-balloons/description/'),
  ('l3gr-32-2', 'b-l3-gr-32', 2, 'Consert tickets', 'https://cses.fi/problemset/task/1091')
) AS q(id, block, pos, title, url)
JOIN core.curriculum_blocks b ON b.id = q.block
ON CONFLICT (id) DO NOTHING;

-- ---------------------------------------------------------------- BONUS (earlier placeholders and old imports)

INSERT INTO core.curriculum_topics (level, name, position, required, created_by)
SELECT 3, 'BONUS', (SELECT COALESCE(max(position), 0) + 1 FROM core.curriculum_topics WHERE level = 3), false, 'soumya ranjan sahoo'
WHERE NOT EXISTS (SELECT 1 FROM core.curriculum_topics WHERE level = 3 AND lower(name) = 'bonus');

INSERT INTO core.curriculum_questions (id, level, topic, subtopic, step, title, source, url, notes, origin, created_by)
SELECT 'bonus-' || q.id, 3, 'BONUS', NULL, q.step, q.title, q.source, q.url, 'Was in ' || q.topic || COALESCE(' › ' || q.subtopic, ''), 'roadmap', 'soumya ranjan sahoo'
FROM core.curriculum_questions q
WHERE q.level = 3 AND q.topic = 'Greedy Algorithms' AND q.created_by IN ('Dummy seed', 'Imported from the Interactions app')
ON CONFLICT (id) DO NOTHING;

UPDATE core.curriculum_questions SET archived = true
WHERE level = 3 AND topic = 'Greedy Algorithms' AND created_by IN ('Dummy seed', 'Imported from the Interactions app') AND NOT archived;

COMMIT;
