-- Level 1 › Arrays interaction sheet → Question Bank (core.curriculum_blocks + core.curriculum_questions).
--
-- One block per row of the sheet (Array Traversal, Prefix & Suffix sum, Kadane's Algo, Array Adhoc,
-- Array + Map / Set), with its columns as written: step label, revisit, how many to ask, hints, time,
-- expectation. Questions are the sheet's pools, word for word.
-- Placement (agreed with the curriculum owner): rows go to the standard step their name says —
-- Theory → 1.1, easy standard → 2.1, easy tweaked → 2.2, medium standard → 3.1, medium tweaked → 3.2
-- (the sheet numbers some rows 1.1–2.2 or labels Kadane's easy tweaked row "1.1"; the label is kept).
-- launchpad links are stored as https://. Four Kadane links carried a personal launchpad login token
-- (auth_code=…); it is left out, the rest of each link is as given. Array Traversal's empty theory
-- item "5." is skipped. Kept as given: Array + Map / Set "Four Sum II" has the same link as "Two Sum",
-- and Prefix & Suffix sum's "IIya and queries" links to the course page.
--
-- Also: the "Dummy seed" placeholders and the questions imported from the old Interactions app in
-- Level 1 › Arrays move to the Level 1 BONUS topic (copied, originals archived, so they can be restored).
--
-- Needs migration 20261127000001_curriculum_blocks. Safe to run again: fixed ids, ON CONFLICT DO NOTHING.
-- The change log records it as an Excel import ("Level 1 Arrays interaction sheet") by soumya ranjan sahoo.
--   psql "$WEB_DATABASE_URL" -v ON_ERROR_STOP=1 -f platform/db/content/20261129_level1_arrays_sheet.sql

BEGIN;

SELECT set_config('app.source', 'excel', true),
       set_config('app.source_detail', 'Level 1 Arrays interaction sheet', true),
       set_config('app.actor_staff_id', COALESCE((SELECT id::text FROM core.staff WHERE lower(name) = 'soumya ranjan sahoo' LIMIT 1), ''), true),
       set_config('app.actor_name', 'soumya ranjan sahoo', true),
       set_config('app.actor_email', COALESCE((SELECT lower(email::text) FROM core.staff WHERE lower(name) = 'soumya ranjan sahoo' LIMIT 1), ''), true),
       set_config('app.actor_role', 'admin', true);

-- ---------------------------------------------------------------- blocks (the sheet's rows)

INSERT INTO core.curriculum_blocks (id, level, topic_id, position, step, rating_step, pool_note, ask, hints, revisit, minutes, expectation, created_by)
SELECT b.id, 1, t.id, b.position, b.step, b.rating_step, '', b.ask, b.hints, b.revisit, b.minutes, b.expectation, 'soumya ranjan sahoo'
FROM (VALUES
  -- Array Traversal
  ('b-l1-arr-tr-11', 1, '1.1', 'Theory question', 'pick any 2', 'NO hints are given', 'Mandatory to complete this step', '5 min(both)',
   'Should answer boht of them correctly, In case student did not answer correctly, ask them studey these basic questions & move to next step.'),
  ('b-l1-arr-tr-21', 2, '2.1', '1.1 easy - standard question', 'pick any 1', 'NO hints are given', 'Mandatory to complete this step', '15 min',
   $t$Student should solve both the questions according to flow we decided
If not able to do so stop the interaction and ask him to revisit easy - standard questions$t$),
  ('b-l1-arr-tr-22', 3, '2.2', '1.2 easy - tweeked question', 'pick any 1', $t$If need, one hint or two hints are given based on student's logic & progress$t$,
   $t$NOT Mandatory to complete this step;
Based on student understading this can be excluded$t$, '15 min',
   $t$Student should solve the question according to flow we decided
If not able to do so stop the interaction and ask him to solve some external easy problems$t$),
  ('b-l1-arr-tr-31', 4, '3.1', '2.1 medium standard question', 'Pick any 1', 'NO hints are given', 'Mandatory to complete this step', '20 min',
   $t$Student should solve the question according to flow we decided
If not able to do so stop the interaction and ask him to revisit medium - standard questions$t$),
  ('b-l1-arr-tr-32', 5, '3.2', '2.2 medium tweeked question', 'pick any 1', $t$If need, one hint or two hints are given based on student's logic & progress$t$,
   $t$NOT mandatory to answer this Question, can proceed to next step even if the student didnt answer
after the interaction ask the student to try solving that question before moving to next topic/subtopic$t$, '25 min',
   $t$Student should solve the question according to flow we decided
If not able to come with an approach after 10 min or if you think student is taking more time  try giving 1 or 2 hints.
ask to practice some more problems related to the topic.$t$),

  -- Prefix & Suffix sum
  ('b-l1-arr-ps-11', 6, '1.1', 'Theory', 'pick 1 from easy, 1 from medium', 'No hints are given', 'Mandatory to complete this step', '8 min(both)',
   'Must know about the basics of prefix and suffix sum'),
  ('b-l1-arr-ps-21', 7, '2.1', '2.1 Easy Standard questions', 'pick any 2', $t$If need, one hint or two hints are given based on student's logic & progress$t$, 'Mandatory to complete this step', '10 min',
   'Here student should be able to clearly explain the logic and implement the same independently. If the student is unable to do so, he/she needs to revisit the 2.1 Easy Standard questions.'),
  ('b-l1-arr-ps-22', 8, '2.2', '2.2 Easy Tweaked questions', 'Pick any 1', $t$If need, one hint or two hints are given based on student's logic & progress$t$,
   $t$NOT Mandatory to complete this step;
Based on student understading this can be excluded$t$, '10 min',
   'Even if the student is unable to solve it completely, we can continue the interaction to evaluate their problem-solving approach and understanding.'),
  ('b-l1-arr-ps-31', 9, '3.1', '3.1 Medium Standard questions', 'pick any 1', $t$If need, one hint or two hints are given based on student's logic & progress$t$, 'Mandatory to complete this step', '15 min',
   'Here student should be able to clearly explain the logic and implement the same independently. If the student is unable to do so, he/she needs to revisit the 3.1 Medium Standard questions.'),
  ('b-l1-arr-ps-32', 10, '3.2', '3.2 Medium tweaked questions', 'pick any 1', $t$If need, one hint or two hints are given based on student's logic & progress$t$,
   $t$NOT Mandatory to complete this step;
Based on student understading this can be excluded$t$, '20 min',
   'Here student should be able to clearly explain the logic and implement it independently. Students who are able to do so will receive a higher rating.'),

  -- Kadane's Algo
  ('b-l1-arr-kd-11', 11, '1.1', 'Theory', 'pick any 1', 'No hints are given', 'Mandatory to complete this step', '5-8',
   'Should say correct or related to that'),
  ('b-l1-arr-kd-21', 12, '2.1', '1.1 Easy Standard questions', 'Pick any 1', 'No hints are given', 'Mandatory to complete this step', '10-15',
   'Here student should be able to clearly explain the logic and implement the same independently. If the student is unable to do so, he/she needs to revisit the 1.1 Easy Standard questions.'),
  ('b-l1-arr-kd-22', 13, '2.2', '1.1 Easy tweaked questions', 'pick any 1', $t$If need, one hint or two hints are given based on student's logic & progress$t$,
   $t$NOT Mandatory to complete this step;
Based on student understading this can be excluded$t$, '15-20',
   'Even if the student is unable to solve it completely, we can continue the interaction to evaluate their problem-solving approach and understanding.'),
  ('b-l1-arr-kd-31', 14, '3.1', '2.1 Medium Standard questions', 'pick any 1', $t$If need, one hint or two hints are given based on student's logic & progress$t$, 'Mandatory to complete this step', '15-20',
   'Here student should be able to clearly explain the logic and implement the same independently. If the student is unable to do so, he/she needs to revisit the 2.1 Medium Standard questions.'),
  ('b-l1-arr-kd-32', 15, '3.2', '2.2 Medium tweaked questions', 'pick any 1', $t$If need, one hint or two hints are given based on student's logic & progress$t$,
   $t$NOT Mandatory to complete this step;
Based on student understading this can be excluded$t$, '20-25',
   'Here student should be able to clearly explain the logic and implement it independently. Students who are able to do so will receive a higher rating.'),

  -- Array Adhoc
  ('b-l1-arr-ah-21', 16, '2.1', '1.1 easy standard question', 'pick any 1', 'NO hints are given', 'Mandatory to complete this step', '10-15mins',
   'Here student should be able to clearly explain the logic and implement the same independently. If the student is unable to do so, he/she needs to revisit the 1.1 Easy Standard questions.'),
  ('b-l1-arr-ah-22', 17, '2.2', '1.2 easy tweaked question', 'pick any 1', $t$If need, one hint or two hints are given based on student's logic & progress$t$,
   $t$NOT Mandatory to complete this step;
Based on student understading this can be excluded$t$, '15-20mins',
   'Even if the student is unable to solve it completely, we can continue the interaction to evaluate their problem-solving approach and understanding.'),
  ('b-l1-arr-ah-31', 18, '3.1', '2.1 medium standard question', 'pick any 1', 'NO hints are given', 'Mandatory to complete this step', '15-20mins',
   'Here student should be able to clearly explain the logic and implement the same independently. If the student is unable to do so, he/she needs to revisit the 2.1 Medium Standard questions.'),
  ('b-l1-arr-ah-32', 19, '3.2', '2.2 medium tweaked question', 'pick any 1', $t$If need, one hint or two hints are given based on student's logic & progress$t$, 'NOT mandatory to answer, can proceed to next step', '20-30mins',
   'Here student should be able to clearly explain the logic and implement it independently. Students who are able to do so will receive a higher rating.'),

  -- Array + Map / Set
  ('b-l1-arr-am-21', 20, '2.1', '1.1 easy standard question', 'pick any 1', 'NO hints are given', 'Mandatory to complete this step', '10-15mins',
   'Here student should be able to clearly explain the logic and implement the same independently. If the student is unable to do so, he/she needs to revisit the 1.1 Easy Standard questions.'),
  ('b-l1-arr-am-22', 21, '2.2', '1.2 easy tweaked question', 'pick any 1', $t$If need, one hint or two hints are given based on student's logic & progress$t$,
   $t$NOT Mandatory to complete this step;
Based on student understading this can be excluded$t$, '15-20min',
   'Even if the student is unable to solve it completely, we can continue the interaction to evaluate their problem-solving approach and understanding.'),
  ('b-l1-arr-am-31', 22, '3.1', '2.1 medium standard question', 'pick any 1', 'NO hints are given', 'Mandatory to complete this step', '15-20mins',
   'Here student should be able to clearly explain the logic and implement the same independently. If the student is unable to do so, he/she needs to revisit the 2.1 Medium Standard questions.'),
  ('b-l1-arr-am-32', 23, '3.2', '2.2 medium tweaked question', 'pick any 1', $t$If need, one hint or two hints are given based on student's logic & progress$t$, 'NOT mandatory to answer, can proceed to next step', '20-30mins',
   'Here student should be able to clearly explain the logic and implement it independently. Students who are able to do so will receive a higher rating.')
) AS b(id, position, step, rating_step, ask, hints, revisit, minutes, expectation)
JOIN core.curriculum_topics t ON t.level = 1 AND t.name = 'Arrays'
ON CONFLICT (id) DO NOTHING;

-- ---------------------------------------------------------------- questions (the sheet's pools)

INSERT INTO core.curriculum_questions (id, level, topic, subtopic, step, title, source, url, notes, origin, created_by, block_id, pool_group, position, body)
SELECT q.id, 1, 'Arrays', q.subtopic, b.step, q.title, '', q.url, '', 'roadmap', 'soumya ranjan sahoo', q.block, q.grp, q.pos, ''
FROM (VALUES
  -- Array Traversal · Theory (1.1)
  ('l1a-tr-11-1', 'Array Traversal', 'b-l1-arr-tr-11', 1, '', '1. What is an array?', ''),
  ('l1a-tr-11-2', 'Array Traversal', 'b-l1-arr-tr-11', 2, '', '2. How do you declare and initialize an array in C++?', ''),
  ('l1a-tr-11-3', 'Array Traversal', 'b-l1-arr-tr-11', 3, '', '3. What is the difference between vector and array?', ''),
  ('l1a-tr-11-4', 'Array Traversal', 'b-l1-arr-tr-11', 4, '', '4. What is the TC of accessing, inserting and deleting an element in array?', ''),
  -- Array Traversal · easy standard (2.1)
  ('l1a-tr-21-1', 'Array Traversal', 'b-l1-arr-tr-21', 1, '', 'Largest Element', 'https://learning.ccbp.in/question/5fe9e4d2-b33f-498c-a769-faa9a9ca4475'),
  ('l1a-tr-21-2', 'Array Traversal', 'b-l1-arr-tr-21', 2, '', 'Second Largest Element', 'https://learning.ccbp.in/question/4ee068d9-5cac-47dc-89c1-f4ac6ea9de32'),
  ('l1a-tr-21-3', 'Array Traversal', 'b-l1-arr-tr-21', 3, '', 'Remove Specific Element', 'https://learning.ccbp.in/question/af308639-38c1-45b2-8b16-b577019cc8cb'),
  -- Array Traversal · easy tweaked (2.2)
  ('l1a-tr-22-1', 'Array Traversal', 'b-l1-arr-tr-22', 1, '', 'Maximize share Profit', 'https://learning.ccbp.in/question/6e42becb-950e-49cb-87c4-b5cbe7ba6fb1'),
  ('l1a-tr-22-2', 'Array Traversal', 'b-l1-arr-tr-22', 2, '', 'Find the missing number in the array', 'https://launchpad.ccbp.in/question/26cd7c5d-81c2-487a-9cac-998d97133ac6'),
  ('l1a-tr-22-3', 'Array Traversal', 'b-l1-arr-tr-22', 3, '', 'Two Sum', 'https://learning.ccbp.in/question/926ad9b1-d661-46a6-baa8-88f9ba92db17'),
  ('l1a-tr-22-4', 'Array Traversal', 'b-l1-arr-tr-22', 4, '', 'Binary cycle parity', 'https://launchpad.ccbp.in/course?c_id=0afb1b0f-7c8e-4a1e-a6d8-276698d13006&q_id=fe050f83-a344-4568-bdc1-320464e2ab5b&s_id=5e3bd26c-4fa3-4371-92aa-3151b0c480df&t_id=c5c30f37-c6b2-4613-9e32-d1f7ffff2462'),
  -- Array Traversal · medium standard (3.1)
  ('l1a-tr-31-1', 'Array Traversal', 'b-l1-arr-tr-31', 1, '', 'Move zeroes to end of an array', 'https://learning.ccbp.in/question/db40d23a-47d1-4403-892c-66ad827bee5a'),
  ('l1a-tr-31-2', 'Array Traversal', 'b-l1-arr-tr-31', 2, '', 'Matrix Rotation Match', 'https://launchpad.ccbp.in/question/e507eb05-ca6d-4d7f-b40e-d19c687fb52a'),
  -- Array Traversal · medium tweaked (3.2)
  ('l1a-tr-32-1', 'Array Traversal', 'b-l1-arr-tr-32', 1, '', 'Grid Rotation', 'https://learning.ccbp.in/question/ba3c66c8-c837-4dbb-a586-dc756f4bb2d6'),
  ('l1a-tr-32-2', 'Array Traversal', 'b-l1-arr-tr-32', 2, '', 'Zero fill matrix', 'https://learning.ccbp.in/question/204ba663-11c3-4e90-ae83-cd52d27ce649'),

  -- Prefix & Suffix sum · Theory (1.1)
  ('l1a-ps-11-1', 'Prefix & Suffix sum', 'b-l1-arr-ps-11', 1, 'Easy ->', 'What is a prefix sum array?', ''),
  ('l1a-ps-11-2', 'Prefix & Suffix sum', 'b-l1-arr-ps-11', 2, 'Easy ->', 'How do you compute the sum of a subarray from index l to r using prefix sum?', ''),
  ('l1a-ps-11-3', 'Prefix & Suffix sum', 'b-l1-arr-ps-11', 3, 'Medium ->(Pen and Paper problems)', '1. Given the array [2, 4, 6, 8], find its suffix sum array.', ''),
  ('l1a-ps-11-4', 'Prefix & Suffix sum', 'b-l1-arr-ps-11', 4, 'Medium ->(Pen and Paper problems)', '2. Given the array [1, 2, 3, 4, 5], find the sum of elements from index 1 to index 3 using a prefix sum array?', ''),
  -- Prefix & Suffix sum · 2.1
  ('l1a-ps-21-1', 'Prefix & Suffix sum', 'b-l1-arr-ps-21', 1, '', 'Find Pivot Index', 'https://launchpad.ccbp.in/question/d591f3a3-1123-422b-b877-1aeaf8ab8f5d'),
  ('l1a-ps-21-2', 'Prefix & Suffix sum', 'b-l1-arr-ps-21', 2, '', 'Find the Highest Altitude', 'https://launchpad.ccbp.in/question/89ac307a-4c0c-4b0f-bb7f-c46ed5532318'),
  -- Prefix & Suffix sum · 2.2
  ('l1a-ps-22-1', 'Prefix & Suffix sum', 'b-l1-arr-ps-22', 1, '', 'IIya and queries', 'https://launchpad.ccbp.in/course?c_id=0afb1b0f-7c8e-4a1e-a6d8-276698d13006'),
  -- Prefix & Suffix sum · 3.1
  ('l1a-ps-31-1', 'Prefix & Suffix sum', 'b-l1-arr-ps-31', 1, '', 'Maximum Subarray Product', 'https://launchpad.ccbp.in/question/a0a2d61f-aa51-45a1-abb6-69eaf90dda3c'),
  ('l1a-ps-31-2', 'Prefix & Suffix sum', 'b-l1-arr-ps-31', 2, '', 'IIya and queries', 'https://launchpad.ccbp.in/course?c_id=0afb1b0f-7c8e-4a1e-a6d8-276698d13006'),
  -- Prefix & Suffix sum · 3.2
  ('l1a-ps-32-1', 'Prefix & Suffix sum', 'b-l1-arr-ps-32', 1, '', 'Left and Right Sum Differences', 'https://launchpad.ccbp.in/question/3310b37c-04a9-41a3-8ff1-b7cfc7790d3c'),
  ('l1a-ps-32-2', 'Prefix & Suffix sum', 'b-l1-arr-ps-32', 2, '', 'Product of Array Except Self', 'https://launchpad.ccbp.in/question/899ad975-6a8f-4ad6-b7f9-69cf8a12777a'),

  -- Kadane's Algo · Theory (1.1)
  ('l1a-kd-11-1', $t$Kadane's Algo$t$, 'b-l1-arr-kd-11', 1, '', 'What is the time and space complexity of Kadane’s algorithm?', ''),
  ('l1a-kd-11-2', $t$Kadane's Algo$t$, 'b-l1-arr-kd-11', 2, '', 'What decision do we make at each step of Kadane’s algorithm?', ''),
  ('l1a-kd-11-3', $t$Kadane's Algo$t$, 'b-l1-arr-kd-11', 3, '', 'How does Kadane’s algorithm handle an array containing only negative numbers?', ''),
  ('l1a-kd-11-4', $t$Kadane's Algo$t$, 'b-l1-arr-kd-11', 4, '', 'Why do we compare the current element with the running sum plus the current element?', ''),
  -- Kadane's Algo · easy standard (2.1)
  ('l1a-kd-21-1', $t$Kadane's Algo$t$, 'b-l1-arr-kd-21', 1, '', 'Largest Subarray Sum', 'https://launchpad.ccbp.in/course?c_id=0afb1b0f-7c8e-4a1e-a6d8-276698d13006&q_id=30d5ce14-8819-4717-a685-75996b0367fd&s_id=d0fe78bf-df3a-473e-906d-d4c44d2f68c3&t_id=c5c30f37-c6b2-4613-9e32-d1f7ffff2462'),
  -- Kadane's Algo · easy tweaked (2.2)
  ('l1a-kd-22-1', $t$Kadane's Algo$t$, 'b-l1-arr-kd-22', 1, '', 'Maximum Sum in Circular Sensor Data', 'https://launchpad.ccbp.in/question/a9c04d4c-ed09-43bd-ba7b-7deb142a7dfa'),
  -- Kadane's Algo · medium standard (3.1)
  ('l1a-kd-31-1', $t$Kadane's Algo$t$, 'b-l1-arr-kd-31', 1, '', 'Maximum Absolute sum of any subarray', 'https://launchpad.ccbp.in/course?c_id=0afb1b0f-7c8e-4a1e-a6d8-276698d13006&q_id=3d91a9a1-eab2-44fd-a677-71858f278303&s_id=ae894767-be8c-4ac2-9cb6-f06970d18c59&t_id=c5c30f37-c6b2-4613-9e32-d1f7ffff2462'),
  -- Kadane's Algo · medium tweaked (3.2)
  ('l1a-kd-32-1', $t$Kadane's Algo$t$, 'b-l1-arr-kd-32', 1, '', 'K-concatenation', 'https://launchpad.ccbp.in/course?c_id=0afb1b0f-7c8e-4a1e-a6d8-276698d13006&q_id=bd4052c3-6965-44cd-a811-fc4e6a9b71fe&s_id=ae894767-be8c-4ac2-9cb6-f06970d18c59&t_id=c5c30f37-c6b2-4613-9e32-d1f7ffff2462'),
  ('l1a-kd-32-2', $t$Kadane's Algo$t$, 'b-l1-arr-kd-32', 2, '', 'Maximum subarray', 'https://launchpad.ccbp.in/course?c_id=0afb1b0f-7c8e-4a1e-a6d8-276698d13006&q_id=acd1923a-134e-4565-8c10-33498ddfeb48&s_id=ae894767-be8c-4ac2-9cb6-f06970d18c59&t_id=c5c30f37-c6b2-4613-9e32-d1f7ffff2462'),

  -- Array Adhoc · easy standard (2.1)
  ('l1a-ah-21-1', 'Array Adhoc', 'b-l1-arr-ah-21', 1, '', 'Majority Element I', 'https://launchpad.ccbp.in/question/d94c468e-8d2a-4f79-bb1d-52dd07e3b8a3'),
  ('l1a-ah-21-2', 'Array Adhoc', 'b-l1-arr-ah-21', 2, '', 'Pascals Triangle', 'https://launchpad.ccbp.in/question/10e43610-48cf-4e57-9df6-bf0653020c96'),
  ('l1a-ah-21-3', 'Array Adhoc', 'b-l1-arr-ah-21', 3, '', 'Arrange Colors in Order', 'https://launchpad.ccbp.in/question/34eb42b5-fa3f-488a-a979-f36c7f5c1556'),
  ('l1a-ah-21-4', 'Array Adhoc', 'b-l1-arr-ah-21', 4, '', 'Left and Right Sum Differences', 'https://launchpad.ccbp.in/question/3310b37c-04a9-41a3-8ff1-b7cfc7790d3c'),
  -- Array Adhoc · easy tweaked (2.2)
  ('l1a-ah-22-1', 'Array Adhoc', 'b-l1-arr-ah-22', 1, '', 'Move Zeros to the Front of an Array', 'https://launchpad.ccbp.in/question/465643c3-4821-46d7-bc1b-129f6ccebb92'),
  ('l1a-ah-22-2', 'Array Adhoc', 'b-l1-arr-ah-22', 2, '', 'Finding the Missing Number in an Array', 'https://launchpad.ccbp.in/question/26cd7c5d-81c2-487a-9cac-998d97133ac6'),
  ('l1a-ah-22-3', 'Array Adhoc', 'b-l1-arr-ah-22', 3, '', 'Left Rotate an Array by K Places', 'https://launchpad.ccbp.in/question/9a59b058-931d-4ae5-a054-d146cff7b898'),
  -- Array Adhoc · medium standard (3.1)
  ('l1a-ah-31-1', 'Array Adhoc', 'b-l1-arr-ah-31', 1, '', 'Majority Element II', 'https://launchpad.ccbp.in/question/b1693e68-4569-4024-9032-8e8aca2b0e63'),
  ('l1a-ah-31-2', 'Array Adhoc', 'b-l1-arr-ah-31', 2, '', 'Pascals Triangle II', 'https://launchpad.ccbp.in/question/d9fdf7f8-ec72-4839-9d65-aff6e15e750b'),
  ('l1a-ah-31-3', 'Array Adhoc', 'b-l1-arr-ah-31', 3, '', 'Spiral Matrix', 'https://launchpad.ccbp.in/question/1722944d-d523-4fd4-a551-6e9ee17e67e7'),
  ('l1a-ah-31-4', 'Array Adhoc', 'b-l1-arr-ah-31', 4, '', 'Spiral Matrix II', 'https://launchpad.ccbp.in/question/7d7b141b-2e84-4a66-8d0f-ded445dd05c3'),
  -- Array Adhoc · medium tweaked (3.2)
  ('l1a-ah-32-1', 'Array Adhoc', 'b-l1-arr-ah-32', 1, '', 'Missing and Repeating Elements', 'https://launchpad.ccbp.in/question/122f7bb4-a3df-4106-ae94-4038eebbd5d6'),
  ('l1a-ah-32-2', 'Array Adhoc', 'b-l1-arr-ah-32', 2, '', 'Matrix Rotation Match', 'https://launchpad.ccbp.in/question/e507eb05-ca6d-4d7f-b40e-d19c687fb52a'),
  ('l1a-ah-32-3', 'Array Adhoc', 'b-l1-arr-ah-32', 3, '', 'Signals Sequence', 'https://launchpad.ccbp.in/question/b926e926-8b67-4c5f-b171-642f985ca238'),

  -- Array + Map / Set · easy standard (2.1)
  ('l1a-am-21-1', 'Array + Map / Set', 'b-l1-arr-am-21', 1, '', 'Contains Duplicate', 'https://launchpad.ccbp.in/question/2afc5705-296c-4483-bc74-5ed70e4599f1'),
  ('l1a-am-21-2', 'Array + Map / Set', 'b-l1-arr-am-21', 2, '', 'Two Sum', 'https://launchpad.ccbp.in/question/7c79c6f0-51a7-4bbb-8869-c271aa0defea'),
  -- Array + Map / Set · easy tweaked (2.2)
  ('l1a-am-22-1', 'Array + Map / Set', 'b-l1-arr-am-22', 1, '', 'Find the Highest Altitude', 'https://launchpad.ccbp.in/question/89ac307a-4c0c-4b0f-bb7f-c46ed5532318'),
  ('l1a-am-22-2', 'Array + Map / Set', 'b-l1-arr-am-22', 2, '', 'Maximize Share Profit', 'https://launchpad.ccbp.in/question/6e42becb-950e-49cb-87c4-b5cbe7ba6fb1'),
  ('l1a-am-22-3', 'Array + Map / Set', 'b-l1-arr-am-22', 3, '', 'Ilya and Queries', 'https://launchpad.ccbp.in/question/ab381326-0a5e-4545-b914-b8603ea8b2bb'),
  -- Array + Map / Set · medium standard (3.1)
  ('l1a-am-31-1', 'Array + Map / Set', 'b-l1-arr-am-31', 1, '', 'Three Sum', 'https://launchpad.ccbp.in/question/530b93fe-310b-46fe-9f5a-4eafb3ea5519'),
  ('l1a-am-31-2', 'Array + Map / Set', 'b-l1-arr-am-31', 2, '', 'Four Sum II', 'https://launchpad.ccbp.in/question/7c79c6f0-51a7-4bbb-8869-c271aa0defea'),
  ('l1a-am-31-3', 'Array + Map / Set', 'b-l1-arr-am-31', 3, '', 'Longest Sub-Array with Sum K', 'https://launchpad.ccbp.in/question/1ed8894e-48fb-4207-a40c-0483a29c2cff'),
  -- Array + Map / Set · medium tweaked (3.2)
  ('l1a-am-32-1', 'Array + Map / Set', 'b-l1-arr-am-32', 1, '', 'Longest Subarray With Zero Sum', 'https://launchpad.ccbp.in/question/1d95df54-e934-4cea-bc12-d1b36ae15497'),
  ('l1a-am-32-2', 'Array + Map / Set', 'b-l1-arr-am-32', 2, '', 'Maximum Subarray Product', 'https://launchpad.ccbp.in/question/a0a2d61f-aa51-45a1-abb6-69eaf90dda3c')
) AS q(id, subtopic, block, pos, grp, title, url)
JOIN core.curriculum_blocks b ON b.id = q.block
ON CONFLICT (id) DO NOTHING;

-- ---------------------------------------------------------------- BONUS (earlier placeholders and old imports)

INSERT INTO core.curriculum_topics (level, name, position, required, created_by)
SELECT 1, 'BONUS', (SELECT COALESCE(max(position), 0) + 1 FROM core.curriculum_topics WHERE level = 1), false, 'soumya ranjan sahoo'
WHERE NOT EXISTS (SELECT 1 FROM core.curriculum_topics WHERE level = 1 AND lower(name) = 'bonus');

INSERT INTO core.curriculum_questions (id, level, topic, subtopic, step, title, source, url, notes, origin, created_by)
SELECT 'bonus-' || q.id, 1, 'BONUS', NULL, q.step, q.title, q.source, q.url, 'Was in Arrays › ' || COALESCE(q.subtopic, '-'), 'roadmap', 'soumya ranjan sahoo'
FROM core.curriculum_questions q
WHERE q.level = 1 AND q.topic = 'Arrays' AND q.created_by IN ('Dummy seed', 'Imported from the Interactions app')
ON CONFLICT (id) DO NOTHING;

UPDATE core.curriculum_questions SET archived = true
WHERE level = 1 AND topic = 'Arrays' AND created_by IN ('Dummy seed', 'Imported from the Interactions app') AND NOT archived;

COMMIT;
