-- Level 1 › STL interaction sheet → Question Bank (core.curriculum_blocks + core.curriculum_questions).
--
-- One block per row of the sheet (Stack, Set / Unordered Set, Map / Unordered Map, Queue), with its
-- columns as written: step label, revisit, how many to ask, hints, time, expectation & when to stop.
-- Questions are the sheet's pools, word for word (headings such as "Python Questions" / "BLOCK A: …" are
-- pool headings; markdown marks like `set` and **(Python-specific)** are kept as typed). The sheet
-- already uses the standard steps (1.1 · 1.2 · 2.1 · 2.2 · 3.1 · 3.2). A "name - link" line is the
-- name as title and the link as the link; launchpad links are stored as https://.
--
-- Also: the 16 "Dummy seed" placeholders and the 2 questions imported from the old Interactions app in
-- Level 1 › STL (Valid Anagram, Group Anagrams; both are in the sheet with launchpad links) move to the
-- Level 1 BONUS topic (copied, originals archived, so they can be restored).
--
-- Needs migration 20261127000001_curriculum_blocks. Safe to run again: fixed ids, ON CONFLICT DO NOTHING.
-- The change log records it as an Excel import ("Level 1 STL interaction sheet") by soumya ranjan sahoo.
--   psql "$WEB_DATABASE_URL" -v ON_ERROR_STOP=1 -f platform/db/content/20261129_level1_stl_sheet.sql

BEGIN;

SELECT set_config('app.source', 'excel', true),
       set_config('app.source_detail', 'Level 1 STL interaction sheet', true),
       set_config('app.actor_staff_id', COALESCE((SELECT id::text FROM core.staff WHERE lower(name) = 'soumya ranjan sahoo' LIMIT 1), ''), true),
       set_config('app.actor_name', 'soumya ranjan sahoo', true),
       set_config('app.actor_email', COALESCE((SELECT lower(email::text) FROM core.staff WHERE lower(name) = 'soumya ranjan sahoo' LIMIT 1), ''), true),
       set_config('app.actor_role', 'admin', true);

-- ---------------------------------------------------------------- blocks (the sheet's rows)

INSERT INTO core.curriculum_blocks (id, level, topic_id, position, step, rating_step, pool_note, ask, hints, revisit, minutes, expectation, created_by)
SELECT b.id, 1, t.id, b.position, b.step, b.rating_step, '', b.ask, b.hints, b.revisit, b.minutes, b.expectation, 'soumya ranjan sahoo'
FROM (VALUES
  -- Stack
  ('b-l1-stl-st-11', 1, '1.1', '1.1 Concept & Prerequisites', 'Pick any 3 questions', 'NO hints are given', 'Mandatory to complete this step', '2 mins(both)',
   $t$Here student is expected to answer correctly without hints. In case student dont answer it, pls ask student to revise the basics of stack & continue with next step;
Mark this step as incomplete.$t$),
  ('b-l1-stl-st-21', 2, '2.1', '2.1 easy standard question', 'pick any 2', 'NO hints are given', 'Mandatory to complete this step', 'each - 15 mins',
   $t$Student should solve both the questions according to flow we decided
If not able to do so stop the interaction and ask him to revisit easy - standard questions$t$),
  ('b-l1-stl-st-22', 3, '2.2', '2.2 easy tweaked question', 'pick any 1', $t$If need, one hint or two hints are given based on student's logic & progress$t$,
   $t$Mandatory to complete this step
(priortize portal problems)$t$, '15 - 20 mins',
   $t$Student should solve the question according to flow we decided
If not able to do so stop the interaction and ask him to revisit easy - standard questions$t$),
  ('b-l1-stl-st-31', 4, '3.1', '3.1 medium standard question', 'pick any 1', 'NO hints are given', 'NOT Mandatory to complete this step', '20 mins',
   $t$Student should solve the question according to flow we decided
If not able to do so stop the interaction and ask student to go to next subtopic (Queue)$t$),
  ('b-l1-stl-st-32', 5, '3.2', '3.2 medium tweaked question', 'pick any 1', $t$If need, one hint or two hints are given based on student's logic & progress$t$,
   $t$NOT mandatory to answer, can proceed to next step
(priortize portal problems)$t$, '20 - 25 mins',
   $t$Student should solve the question according to flow we decided
If not able to do so stop the interaction and ask student to go to next subtopic (Queue)$t$),

  -- Set / Unordered Set
  ('b-l1-stl-set-11', 6, '1.1', '1.1 Concept & Prerequisites', 'Pick any 3 questions', 'NO hints are given', 'Mandatory to complete this step', '5 minutes',
   'Student should explain the differences between set, unordered_set, and multiset, their operations, and time complexities without hints. They should understand sorted order, duplicate handling, and the return value of set::insert().'),
  ('b-l1-stl-set-21', 7, '2.1', '2.1 easy standard question', 'pick any 2', 'NO hints are given', 'Mandatory to complete this step', '20–25 minutes, approximately 10–12 minutes per question',
   'Student should explain the problem, describe the approach, answer cross-questions, and explain complexity. If not able to do so stop the interaction and ask him to revisit easy - easy standard questions'),
  ('b-l1-stl-set-22', 8, '2.2', '2.2 easy tweaked question', 'pick any 1', $t$If need, 1-2 are given based on student's logic & progress$t$, 'Mandatory to complete this step', '20–30 minutes, approximately 10–15 minutes per question',
   'Student should apply set concepts to unfamiliar problems, handle duplicates and edge cases, and explain complexity. 1-2 hints may be given. if not able to do so stop the interaction and ask student to go to next subtopic'),
  ('b-l1-stl-set-31', 9, '3.1', '3.1 medium standard question', 'pick any 1', 'NO hints are given', 'Mandatory to complete this step', '15–20 minutes for one question; approximately 30–40 minutes if two distinct questions are assessed',
   'Student must justify the container choice before coding, explain the approach, dry-run the solution, handle edge cases, explain complexity. No hints should be given. If not able to do so stop the interaction and ask him to revisit easy - easy standard questions'),
  ('b-l1-stl-set-32', 10, '3.2', '3.2 medium tweaked question', 'pick any 1', $t$If need,1-2 hints are given based on student's logic & progress$t$, 'If student is able to solve easy  can proceed to next step', '20–30 minutes, approximately 10–15 minutes per question',
   $t$Student should solve the question according to flow we decided
If not able to do so stop the interaction and ask student to go to next topic$t$),

  -- Map / Unordered Map
  ('b-l1-stl-map-11', 11, '1.1', '1.1 Concept & Prerequisites', 'Pick 3-5 questions', 'NO hints are given', 'Mandatory to complete this step', '15 min',
   'Student should explain Maps correctly without hints. If unable, ask them to revise the basics and mark this step as incomplete.'),
  ('b-l1-stl-map-12', 12, '1.2', '1.2 Complexity & Reasoning', 'Pick any 1 from each block', 'NO hints are given', 'Mandatory to complete this step', '15 min',
   'Student should explain the time complexities of Map and Unordered Map, including tree-based vs. hash-based differences. If unable, ask them to revise and mark this step as incomplete'),
  ('b-l1-stl-map-21', 13, '2.1', '2.1 easy standard question', 'pick any 2', 'NO hints are given', 'Mandatory to complete this step', '15 min',
   'Student should solve both questions following the decided flow. If unable, stop the interaction and ask them to revisit Easy–Standard questions.'),
  ('b-l1-stl-map-22', 14, '2.2', '2.2 easy tweaked question', 'Pick any 1', $t$If need, one hint or two hints are given based on student's logic & progress$t$, 'Mandatory to complete this step', '20 min',
   'Even if the student is unable to solve it completely, we can continue the interaction to evaluate their problem-solving approach and understanding.'),
  ('b-l1-stl-map-31', 15, '3.1', '3.1 medium standard question', 'pick any 1', 'NO hints are given', 'Mandatory to complete this step', '25 min',
   'Student should choose the correct Map key and justify the choice. If unable, ask them to revisit Medium–Standard questions'),
  ('b-l1-stl-map-32', 16, '3.2', '3.2 medium tweaked question', 'pick any 1', $t$If need, one hint or two hints are given based on student's logic & progress$t$, 'NOT mandatory to answer, can proceed to next step', '35-40 min',
   'Student should identify the problem-solving pattern (e.g., Prefix Sum + Map). If unable to find the approach within 10 - 20 minutes, ask them to solve it later and move to Topic'),

  -- Queue
  ('b-l1-stl-q-11', 17, '1.1', '1.1 Concept & Prerequisites', 'Pick any 3 questions', 'NO hints are given', 'Mandatory to complete this step', '5-8 min',
   $t$Basic definition questions: 1–2 sentence answers
Concept questions: 2–4 sentence explanations
Difference questions: 2–3 clear points
Implementation questions: basic approach, not code
Application questions: 1–2 relevant examplesz$t$),
  ('b-l1-stl-q-12', 18, '1.2', '1.2 Complexity & Reasoning', 'Pick any 2 from these', 'NO hints are given', 'Mandatory to complete this step', '3-5 min',
   $t$For these Queue complexity questions, we expect students to understand the time and space complexity of basic Queue operations and be able to explain why.

They should know the complexity of enqueue, dequeue, front, rear, search, checking empty/size, and processing all elements.

They should also understand the difference between **time complexity and space complexity**, rather than only memorizing `O(1)` or `O(n)`.$t$),
  ('b-l1-stl-q-21', 19, '2.1', '2.1 easy standard question', 'pick any 2 or 1 depends on student level, if the student is confident just pick one', 'no hints to be given', 'Mandatory to complete this step', '15 - 20 mins',
   'Full flow as above.'),
  ('b-l1-stl-q-22', 20, '2.2', '2.2 easy tweaked question', 'pick any 1', $t$If need, one hint or two hints are given based on student's logic & progress$t$, 'Mandatory to complete this step', '10-15 min',
   $t$They should be able to identify when a Queue is the right data structure, maintain the correct FIFO order, and handle front/rear properly.

They should be able to combine Queue operations with basic logic, simulation, and simple data structures when required.

They should also be able to explain their approach, handle edge cases, and determine the time and space complexity of their solution.$t$),
  ('b-l1-stl-q-31', 21, '3.1', '3.1 medium standard question', 'pick any 1', 'no hints to be given', 'Mandatory to complete this step', '15-20 min',
   $t$Must choose between queue / deque / priority_queue deliberately and justify it, if they don't solve this ask them to revisit medium standard problems$t$),
  ('b-l1-stl-q-32', 22, '3.2', '3.2 medium tweaked', 'pick any 1', $t$If need, one hint or two hints are given based on student's logic & progress$t$, 'NOT mandatory to answer, can proceed to next step', '25-30 min',
   $t$Must choose between queue / deque / priority_queue deliberately and justify it. Also must understand underlying extra algo if there, even if they don't solve this proceed them to next topic.$t$)
) AS b(id, position, step, rating_step, ask, hints, revisit, minutes, expectation)
JOIN core.curriculum_topics t ON t.level = 1 AND t.name = 'STL'
ON CONFLICT (id) DO NOTHING;

-- ---------------------------------------------------------------- questions (the sheet's pools)

INSERT INTO core.curriculum_questions (id, level, topic, subtopic, step, title, source, url, notes, origin, created_by, block_id, pool_group, position, body)
SELECT q.id, 1, 'STL', q.subtopic, b.step, q.title, '', q.url, '', 'roadmap', 'soumya ranjan sahoo', q.block, q.grp, q.pos, ''
FROM (VALUES
  -- Stack · 1.1 Concept & Prerequisites
  ('l1s-st-11-01', 'Stack', 'b-l1-stl-st-11', 1, 'Python Questions', '1. What is a stack?', ''),
  ('l1s-st-11-02', 'Stack', 'b-l1-stl-st-11', 2, 'Python Questions', '2. What does LIFO mean in a stack?', ''),
  ('l1s-st-11-03', 'Stack', 'b-l1-stl-st-11', 3, 'Python Questions', '3. What are the basic operations of a stack?', ''),
  ('l1s-st-11-04', 'Stack', 'b-l1-stl-st-11', 4, 'Python Questions', '4. How do you insert an element into a stack in Python?', ''),
  ('l1s-st-11-05', 'Stack', 'b-l1-stl-st-11', 5, 'Python Questions', '5. How do you remove the top element from a stack in Python?', ''),
  ('l1s-st-11-06', 'Stack', 'b-l1-stl-st-11', 6, 'Python Questions', '6. How do you access the top element of a stack in Python?', ''),
  ('l1s-st-11-07', 'Stack', 'b-l1-stl-st-11', 7, 'Python Questions', '7. How do you check whether a stack is empty in Python?', ''),
  ('l1s-st-11-08', 'Stack', 'b-l1-stl-st-11', 8, 'Python Questions', '8. What happens when you try to remove an element from an empty Python list used as a stack?', ''),
  ('l1s-st-11-09', 'Stack', 'b-l1-stl-st-11', 9, 'Python Questions', '9. What is the time complexity of inserting an element into a stack in Python?', ''),
  ('l1s-st-11-10', 'Stack', 'b-l1-stl-st-11', 10, 'Python Questions', '10. What is the time complexity of removing the top element from a stack in Python?', ''),
  ('l1s-st-11-11', 'Stack', 'b-l1-stl-st-11', 11, 'Python Questions', '11. What is the time complexity of accessing the top element of a stack in Python?', ''),
  ('l1s-st-11-12', 'Stack', 'b-l1-stl-st-11', 12, 'Python Questions', '12. Give one real-life example of a stack.', ''),
  ('l1s-st-11-13', 'Stack', 'b-l1-stl-st-11', 13, 'C++ Questions', '1. What is a stack?', ''),
  ('l1s-st-11-14', 'Stack', 'b-l1-stl-st-11', 14, 'C++ Questions', '2. What does LIFO mean in a stack?', ''),
  ('l1s-st-11-15', 'Stack', 'b-l1-stl-st-11', 15, 'C++ Questions', '3. What are the basic operations of a stack?', ''),
  ('l1s-st-11-16', 'Stack', 'b-l1-stl-st-11', 16, 'C++ Questions', '4. How do you insert an element into a stack in C++?', ''),
  ('l1s-st-11-17', 'Stack', 'b-l1-stl-st-11', 17, 'C++ Questions', '5. How do you remove the top element from a stack in C++?', ''),
  ('l1s-st-11-18', 'Stack', 'b-l1-stl-st-11', 18, 'C++ Questions', '6. How do you access the top element of a stack in C++?', ''),
  ('l1s-st-11-19', 'Stack', 'b-l1-stl-st-11', 19, 'C++ Questions', '7. How do you check whether a stack is empty in C++?', ''),
  ('l1s-st-11-20', 'Stack', 'b-l1-stl-st-11', 20, 'C++ Questions', '8. What happens when you try to remove an element from an empty C++ stack?', ''),
  ('l1s-st-11-21', 'Stack', 'b-l1-stl-st-11', 21, 'C++ Questions', '9. What is the time complexity of inserting an element into a stack in C++?', ''),
  ('l1s-st-11-22', 'Stack', 'b-l1-stl-st-11', 22, 'C++ Questions', '10. What is the time complexity of removing the top element from a stack in C++?', ''),
  ('l1s-st-11-23', 'Stack', 'b-l1-stl-st-11', 23, 'C++ Questions', '11. What is the time complexity of accessing the top element of a stack in C++?', ''),
  ('l1s-st-11-24', 'Stack', 'b-l1-stl-st-11', 24, 'C++ Questions', '12. Give one real-life example of a stack.', ''),
  -- Stack · 2.1
  ('l1s-st-21-1', 'Stack', 'b-l1-stl-st-21', 1, '', 'Special Stack Operations', 'https://launchpad.ccbp.in/question/28781b3d-0c90-459a-93ce-6fc77c909219'),
  ('l1s-st-21-2', 'Stack', 'b-l1-stl-st-21', 2, '', 'Balanced Parenthesis', 'https://launchpad.ccbp.in/question/af9a3af2-3528-4f85-8eb5-af68b93d0a77'),
  ('l1s-st-21-3', 'Stack', 'b-l1-stl-st-21', 3, '', 'Scoreboard Stack Evaluation', 'https://launchpad.ccbp.in/question/286d68a2-3718-4987-865f-794b4cd37af1'),
  ('l1s-st-21-4', 'Stack', 'b-l1-stl-st-21', 4, '', 'Adjacent Pair Collapse', 'https://launchpad.ccbp.in/question/e8bd030c-ec2e-4f18-96e5-404c99d3fb0b'),
  -- Stack · 2.2
  ('l1s-st-22-1', 'Stack', 'b-l1-stl-st-22', 1, '', '1.Stack Implementation Using Arrays', 'https://learning.ccbp.in/question/b273fa40-3e14-464b-83a0-1093aab643c7'),
  ('l1s-st-22-2', 'Stack', 'b-l1-stl-st-22', 2, '', '2.Restrictive Candy Crush', 'https://learning.ccbp.in/question/c2e590d8-1e84-4360-a551-750d7b323f4e'),
  ('l1s-st-22-3', 'Stack', 'b-l1-stl-st-22', 3, '', '3. palindrome number', 'https://leetcode.com/problems/palindrome-number/description/'),
  ('l1s-st-22-4', 'Stack', 'b-l1-stl-st-22', 4, '', '4. Baseball Game - LeetCode Easy', 'https://leetcode.com/problems/baseball-game/'),
  ('l1s-st-22-5', 'Stack', 'b-l1-stl-st-22', 5, '', '5. Backspace String Compare - LeetCode Easy', 'https://leetcode.com/problems/backspace-string-compare/'),
  ('l1s-st-22-6', 'Stack', 'b-l1-stl-st-22', 6, '', '6. Make The String Great - LeetCode Easy', 'https://leetcode.com/problems/make-the-string-great/'),
  -- Stack · 3.1
  ('l1s-st-31-1', 'Stack', 'b-l1-stl-st-31', 1, '', 'Longest Valid Parentheses', 'https://launchpad.ccbp.in/question/5f549f49-7e2f-4db6-ab11-da2cedf39cc2'),
  ('l1s-st-31-2', 'Stack', 'b-l1-stl-st-31', 2, '', 'Shortest Bracket Completion', 'https://launchpad.ccbp.in/question/17b70949-c29a-425b-8af2-2f7d6984c7cf'),
  ('l1s-st-31-3', 'Stack', 'b-l1-stl-st-31', 3, '', 'Binary Pair Elimination', 'https://launchpad.ccbp.in/question/393ec30c-0567-4380-b2ed-dc606b837533'),
  ('l1s-st-31-4', 'Stack', 'b-l1-stl-st-31', 4, '', 'Stack Ball Elimination', 'https://launchpad.ccbp.in/question/a5949af8-24f4-4dde-bae0-3000c58dd354'),
  -- Stack · 3.2
  ('l1s-st-32-1', 'Stack', 'b-l1-stl-st-32', 1, '', 'Daily Temperatures - LeetCode Medium', 'https://leetcode.com/problems/daily-temperatures/'),
  ('l1s-st-32-2', 'Stack', 'b-l1-stl-st-32', 2, '', 'Evaluate Reverse Polish Notation - LeetCode Medium', 'https://leetcode.com/problems/evaluate-reverse-polish-notation/'),
  ('l1s-st-32-3', 'Stack', 'b-l1-stl-st-32', 3, '', 'Asteroid Collision - LeetCode Medium', 'https://leetcode.com/problems/asteroid-collision/'),
  ('l1s-st-32-4', 'Stack', 'b-l1-stl-st-32', 4, '', 'Decode String - LeetCode Medium', 'https://leetcode.com/problems/decode-string/'),
  ('l1s-st-32-5', 'Stack', 'b-l1-stl-st-32', 5, '', 'Simplify Path - LeetCode Medium', 'https://leetcode.com/problems/simplify-path/'),
  ('l1s-st-32-6', 'Stack', 'b-l1-stl-st-32', 6, '', 'CodeChef Stack Problem', 'https://www.codechef.com/practice/course/stacks-and-queues-new/STACKQUE06/problems/DRKTZ01'),

  -- Set / Unordered Set · 1.1
  ('l1s-set-11-01', 'Set / Unordered Set', 'b-l1-stl-set-11', 1, '## Python Questions – Set', '1. What is a set in Python?', ''),
  ('l1s-set-11-02', 'Set / Unordered Set', 'b-l1-stl-set-11', 2, '## Python Questions – Set', '2. Can a Python `set` store duplicate elements?', ''),
  ('l1s-set-11-03', 'Set / Unordered Set', 'b-l1-stl-set-11', 3, '## Python Questions – Set', '3. What are the basic operations performed on a Python `set`?', ''),
  ('l1s-set-11-04', 'Set / Unordered Set', 'b-l1-stl-set-11', 4, '## Python Questions – Set', '4. How do you add an element to a Python `set`?', ''),
  ('l1s-set-11-05', 'Set / Unordered Set', 'b-l1-stl-set-11', 5, '## Python Questions – Set', '5. How do you remove an element from a Python `set`?', ''),
  ('l1s-set-11-06', 'Set / Unordered Set', 'b-l1-stl-set-11', 6, '## Python Questions – Set', '6. How do you check whether an element exists in a Python `set`?', ''),
  ('l1s-set-11-07', 'Set / Unordered Set', 'b-l1-stl-set-11', 7, '## Python Questions – Set', '7. What is the difference between `remove()` and `discard()` in a Python `set`?', ''),
  ('l1s-set-11-08', 'Set / Unordered Set', 'b-l1-stl-set-11', 8, '## Python Questions – Set', '8. Does a Python `set` maintain elements in sorted order?', ''),
  ('l1s-set-11-09', 'Set / Unordered Set', 'b-l1-stl-set-11', 9, '## Python Questions – Set', '9. Can a Python `set` store elements of different data types?', ''),
  ('l1s-set-11-10', 'Set / Unordered Set', 'b-l1-stl-set-11', 10, '## Python Questions – Set', '10. What is the average time complexity of adding an element to a Python `set`?', ''),
  ('l1s-set-11-11', 'Set / Unordered Set', 'b-l1-stl-set-11', 11, '## C++ Questions – Set / Unordered Set', '1. What is the difference between `set`, `unordered_set`, and `multiset` in C++?', ''),
  ('l1s-set-11-12', 'Set / Unordered Set', 'b-l1-stl-set-11', 12, '## C++ Questions – Set / Unordered Set', '2. What are the basic operations performed on a C++ `set`?', ''),
  ('l1s-set-11-13', 'Set / Unordered Set', 'b-l1-stl-set-11', 13, '## C++ Questions – Set / Unordered Set', '3. What is the time complexity of `insert()`, `erase()`, and `find()` in a `set`?', ''),
  ('l1s-set-11-14', 'Set / Unordered Set', 'b-l1-stl-set-11', 14, '## C++ Questions – Set / Unordered Set', '4. What is the average time complexity of `insert()`, `erase()`, and `find()` in an `unordered_set`?', ''),
  ('l1s-set-11-15', 'Set / Unordered Set', 'b-l1-stl-set-11', 15, '## C++ Questions – Set / Unordered Set', '5. In what order are elements stored in a `set`?', ''),
  ('l1s-set-11-16', 'Set / Unordered Set', 'b-l1-stl-set-11', 16, '## C++ Questions – Set / Unordered Set', '6. Can a `set` store duplicate elements? Why?', ''),
  ('l1s-set-11-17', 'Set / Unordered Set', 'b-l1-stl-set-11', 17, '## C++ Questions – Set / Unordered Set', '7. Can an `unordered_set` store duplicate elements?', ''),
  ('l1s-set-11-18', 'Set / Unordered Set', 'b-l1-stl-set-11', 18, '## C++ Questions – Set / Unordered Set', '8. How do you insert an element into a C++ `set`?', ''),
  ('l1s-set-11-19', 'Set / Unordered Set', 'b-l1-stl-set-11', 19, '## C++ Questions – Set / Unordered Set', '9. How do you delete an element from a C++ `unordered_set`?', ''),
  ('l1s-set-11-20', 'Set / Unordered Set', 'b-l1-stl-set-11', 20, '## C++ Questions – Set / Unordered Set', '10. How do you check whether an element exists in a C++ `set`?', ''),
  -- Set / Unordered Set · 2.1
  ('l1s-set-21-1', 'Set / Unordered Set', 'b-l1-stl-set-21', 1, '', 'Set Operations', 'https://launchpad.ccbp.in/question/d52cc090-48ea-4e48-8adf-0e1e216344b3'),
  ('l1s-set-21-2', 'Set / Unordered Set', 'b-l1-stl-set-21', 2, '', 'contains Duplicates', 'https://launchpad.ccbp.in/question/03be2b2a-9ad1-49e9-a933-7768cd252f70'),
  ('l1s-set-21-3', 'Set / Unordered Set', 'b-l1-stl-set-21', 3, '', 'Jewel Stone Count', 'https://launchpad.ccbp.in/question/92e1334e-5fbe-42db-b978-3b0f4bda8294'),
  ('l1s-set-21-4', 'Set / Unordered Set', 'b-l1-stl-set-21', 4, '', 'unique frequency check', 'https://launchpad.ccbp.in/question/fe172e88-1c70-4a63-9beb-ec3b49a7cfed'),
  -- Set / Unordered Set · 2.2
  ('l1s-set-22-1', 'Set / Unordered Set', 'b-l1-stl-set-22', 1, '', '1. Happy Numbers - LeetCode Easy', 'https://leetcode.com/problems/happy-number/'),
  ('l1s-set-22-2', 'Set / Unordered Set', 'b-l1-stl-set-22', 2, '', '2. N-repeated Element in Size 2N array - LeetCode Easy', 'https://leetcode.com/problems/n-repeated-element-in-size-2n-array/description/'),
  ('l1s-set-22-3', 'Set / Unordered Set', 'b-l1-stl-set-22', 3, '', '3. Intersection of Two Arrays II - LeetCode Easy', 'https://leetcode.com/problems/intersection-of-two-arrays-ii/'),
  ('l1s-set-22-4', 'Set / Unordered Set', 'b-l1-stl-set-22', 4, '', '4. Single Number - LeetCode Easy', 'https://leetcode.com/problems/single-number/'),
  ('l1s-set-22-5', 'Set / Unordered Set', 'b-l1-stl-set-22', 5, '', '5. Distribute Candies - LeetCode Easy', 'https://leetcode.com/problems/distribute-candies/description/'),
  ('l1s-set-22-6', 'Set / Unordered Set', 'b-l1-stl-set-22', 6, '', '6. Unique Morse Code Words - LeetCode Easy', 'https://leetcode.com/problems/unique-morse-code-words/'),
  ('l1s-set-22-7', 'Set / Unordered Set', 'b-l1-stl-set-22', 7, '', '7. Missing Number - LeetCode Easy', 'https://leetcode.com/problems/missing-number/'),
  -- Set / Unordered Set · 3.1
  ('l1s-set-31-1', 'Set / Unordered Set', 'b-l1-stl-set-31', 1, '', 'Longest Substring Without Repeating Characters', 'https://launchpad.ccbp.in/question/6122a8f7-be46-4361-a499-228a6c37a332'),
  ('l1s-set-31-2', 'Set / Unordered Set', 'b-l1-stl-set-31', 2, '', 'intersection of two sorted arrays', 'https://launchpad.ccbp.in/question/34d25569-55da-4de9-bde2-107637024792'),
  -- Set / Unordered Set · 3.2
  ('l1s-set-32-1', 'Set / Unordered Set', 'b-l1-stl-set-32', 1, '', '4. Find All Duplicates in an Array - LeetCode Medium', 'https://leetcode.com/problems/find-all-duplicates-in-an-array/'),
  ('l1s-set-32-2', 'Set / Unordered Set', 'b-l1-stl-set-32', 2, '', '9. Number of Good Ways to Split a String - LeetCode Medium', 'https://leetcode.com/problems/number-of-good-ways-to-split-a-string/'),
  ('l1s-set-32-3', 'Set / Unordered Set', 'b-l1-stl-set-32', 3, '', '10. Unique Length-3 Palindromic Subsequences - LeetCode Medium', 'https://leetcode.com/problems/unique-length-3-palindromic-subsequences/description/'),
  ('l1s-set-32-4', 'Set / Unordered Set', 'b-l1-stl-set-32', 4, '', '13. Sum of Two Values - CSES 1640', 'https://cses.fi/problemset/task/1640'),
  ('l1s-set-32-5', 'Set / Unordered Set', 'b-l1-stl-set-32', 5, '', '14. Happy Numbers', 'https://leetcode.com/problems/happy-number/description/'),

  -- Map / Unordered Map · 1.1
  ('l1s-map-11-1', 'Map / Unordered Map', 'b-l1-stl-map-11', 1, '', '1. What is a `map` in C++?', ''),
  ('l1s-map-11-2', 'Map / Unordered Map', 'b-l1-stl-map-11', 2, '', '2. What is the difference between `map` and `unordered_map`?', ''),
  ('l1s-map-11-3', 'Map / Unordered Map', 'b-l1-stl-map-11', 3, '', '3. How do you insert a key-value pair into a `map`?', ''),
  ('l1s-map-11-4', 'Map / Unordered Map', 'b-l1-stl-map-11', 4, '', '4. How do you access the value associated with a key?', ''),
  ('l1s-map-11-5', 'Map / Unordered Map', 'b-l1-stl-map-11', 5, '', '5. How do you check whether a key exists in a `map`?', ''),
  ('l1s-map-11-6', 'Map / Unordered Map', 'b-l1-stl-map-11', 6, '', '6. In what order are the keys stored in a `map`?', ''),
  ('l1s-map-11-7', 'Map / Unordered Map', 'b-l1-stl-map-11', 7, '', '7. How do you create a dictionary in Python? **(Python-specific)**', ''),
  ('l1s-map-11-8', 'Map / Unordered Map', 'b-l1-stl-map-11', 8, '', '8. How do you add and access key-value pairs in a Python dictionary? **(Python-specific)**', ''),
  ('l1s-map-11-9', 'Map / Unordered Map', 'b-l1-stl-map-11', 9, '', '9. How do you check whether a key exists and delete it from a Python dictionary? **(Python-specific)**', ''),
  -- Map / Unordered Map · 1.2
  ('l1s-map-12-1', 'Map / Unordered Map', 'b-l1-stl-map-12', 1, 'BLOCK A: Basic Complexity', '1. What is the time complexity of inserting an element into a map and an unordered_map?', ''),
  ('l1s-map-12-2', 'Map / Unordered Map', 'b-l1-stl-map-12', 2, 'BLOCK A: Basic Complexity', '2. What is the space complexity of storing n elements in a map?', ''),
  ('l1s-map-12-3', 'Map / Unordered Map', 'b-l1-stl-map-12', 3, 'BLOCK A: Basic Complexity', '3. How can you find the key with the largest value in a map?', ''),
  ('l1s-map-12-4', 'Map / Unordered Map', 'b-l1-stl-map-12', 4, 'BLOCK B: Basic Understanding', '1. Which is generally faster for counting word frequencies: map or unordered_map?', ''),
  ('l1s-map-12-5', 'Map / Unordered Map', 'b-l1-stl-map-12', 5, 'BLOCK B: Basic Understanding', '2. Why is unordered_map usually faster than map?', ''),
  ('l1s-map-12-6', 'Map / Unordered Map', 'b-l1-stl-map-12', 6, 'BLOCK B: Basic Understanding', '3. If you want the keys in sorted order, which should you use: map or unordered_map?', ''),
  -- Map / Unordered Map · 2.1
  ('l1s-map-21-1', 'Map / Unordered Map', 'b-l1-stl-map-21', 1, '', '1.Valid Anagram', 'https://launchpad.ccbp.in/question/97a9bfba-bc6d-427c-b278-8be52c9c9abf'),
  ('l1s-map-21-2', 'Map / Unordered Map', 'b-l1-stl-map-21', 2, '', '2. Group Anagrams', 'https://launchpad.ccbp.in/question/f04e0fd8-9ae7-4071-9c02-edb126bf5ee1'),
  ('l1s-map-21-3', 'Map / Unordered Map', 'b-l1-stl-map-21', 3, '', '3.Word Frequency Count', 'https://launchpad.ccbp.in/question/6e20a4d4-118d-4ae7-80b5-8ae065a3f0e8'),
  -- Map / Unordered Map · 2.2
  ('l1s-map-22-1', 'Map / Unordered Map', 'b-l1-stl-map-22', 1, '', '1. Roman to Integer - Leetcode Easy', 'https://leetcode.com/problems/roman-to-integer/'),
  ('l1s-map-22-2', 'Map / Unordered Map', 'b-l1-stl-map-22', 2, '', '2. Ransom Note - LeetCode Easy', 'https://leetcode.com/problems/ransom-note/'),
  ('l1s-map-22-3', 'Map / Unordered Map', 'b-l1-stl-map-22', 3, '', '3. First Unique Character in a String - LeetCode Easy', 'https://leetcode.com/problems/first-unique-character-in-a-string/'),
  ('l1s-map-22-4', 'Map / Unordered Map', 'b-l1-stl-map-22', 4, '', '5. Find the Difference - LeetCode Easy', 'https://leetcode.com/problems/find-the-difference/'),
  ('l1s-map-22-5', 'Map / Unordered Map', 'b-l1-stl-map-22', 5, '', '6. Word Pattern - LeetCode Easy', 'https://leetcode.com/problems/word-pattern/'),
  ('l1s-map-22-6', 'Map / Unordered Map', 'b-l1-stl-map-22', 6, '', '7. Isomorphic Strings - LeetCode Easy', 'https://leetcode.com/problems/isomorphic-strings/'),
  ('l1s-map-22-7', 'Map / Unordered Map', 'b-l1-stl-map-22', 7, '', '8. Most Common Word - LeetCode Easy', 'https://leetcode.com/problems/most-common-word/'),
  ('l1s-map-22-8', 'Map / Unordered Map', 'b-l1-stl-map-22', 8, '', '9. Maximum Number of Balloons - LeetCode Easy', 'https://leetcode.com/problems/maximum-number-of-balloons/'),
  -- Map / Unordered Map · 3.1
  ('l1s-map-31-1', 'Map / Unordered Map', 'b-l1-stl-map-31', 1, '', '1.Group Anagrams', 'https://launchpad.ccbp.in/question/f04e0fd8-9ae7-4071-9c02-edb126bf5ee1'),
  ('l1s-map-31-2', 'Map / Unordered Map', 'b-l1-stl-map-31', 2, '', '2.Word Frequency Count', 'https://launchpad.ccbp.in/question/6e20a4d4-118d-4ae7-80b5-8ae065a3f0e8'),
  -- Map / Unordered Map · 3.2
  ('l1s-map-32-1', 'Map / Unordered Map', 'b-l1-stl-map-32', 1, '', '1. Top K Frequent Elements - LeetCode Medium', 'https://leetcode.com/problems/top-k-frequent-elements/'),
  ('l1s-map-32-2', 'Map / Unordered Map', 'b-l1-stl-map-32', 2, '', '2. 4Sum II - LeetCode Medium', 'https://leetcode.com/problems/4sum-ii/'),
  ('l1s-map-32-3', 'Map / Unordered Map', 'b-l1-stl-map-32', 3, '', '3. Count Nice Pairs in an Array - Leetcode Medium', 'https://leetcode.com/problems/count-nice-pairs-in-an-array'),
  ('l1s-map-32-4', 'Map / Unordered Map', 'b-l1-stl-map-32', 4, '', '4. Find Original Array From Doubled Array - Leetcode Medium', 'https://leetcode.com/problems/find-original-array-from-doubled-array'),
  ('l1s-map-32-5', 'Map / Unordered Map', 'b-l1-stl-map-32', 5, '', '5. Number of Boomerangs - Leetcode Medium', 'https://leetcode.com/problems/number-of-boomerangs'),
  ('l1s-map-32-6', 'Map / Unordered Map', 'b-l1-stl-map-32', 6, '', '6.K-diff Pairs in an Array - Leetcode Medium', 'https://leetcode.com/problems/k-diff-pairs-in-an-array/'),

  -- Queue · 1.1
  ('l1s-q-11-01', 'Queue', 'b-l1-stl-q-11', 1, '', '1. What is a Queue?', ''),
  ('l1s-q-11-02', 'Queue', 'b-l1-stl-q-11', 2, '', '2. What does FIFO mean?', ''),
  ('l1s-q-11-03', 'Queue', 'b-l1-stl-q-11', 3, '', '3. What are the basic operations of a Queue?', ''),
  ('l1s-q-11-04', 'Queue', 'b-l1-stl-q-11', 4, '', '4. What are `enqueue` and `dequeue`?', ''),
  ('l1s-q-11-05', 'Queue', 'b-l1-stl-q-11', 5, '', '5. What are `front` and `rear` in a Queue?', ''),
  ('l1s-q-11-06', 'Queue', 'b-l1-stl-q-11', 6, '', '6. How is a Queue different from a Stack?', ''),
  ('l1s-q-11-07', 'Queue', 'b-l1-stl-q-11', 7, '', '7. How do you create a Queue in Python? **(Python-specific)**', ''),
  ('l1s-q-11-08', 'Queue', 'b-l1-stl-q-11', 8, '', '8. How do you add and remove elements from a Queue in Python? **(Python-specific)**', ''),
  ('l1s-q-11-09', 'Queue', 'b-l1-stl-q-11', 9, '', '9. How do you access the front element of a Queue in Python? **(Python-specific)**', ''),
  ('l1s-q-11-10', 'Queue', 'b-l1-stl-q-11', 10, '', '10. What happens when you try to remove an element from an empty Queue in Python? **(Python-specific)**', ''),
  -- Queue · 1.2
  ('l1s-q-12-01', 'Queue', 'b-l1-stl-q-12', 1, '', '1. What is the time complexity of `enqueue()`?', ''),
  ('l1s-q-12-02', 'Queue', 'b-l1-stl-q-12', 2, '', '2. What is the time complexity of `dequeue()`?', ''),
  ('l1s-q-12-03', 'Queue', 'b-l1-stl-q-12', 3, '', '3. What is the time complexity of accessing the front element?', ''),
  ('l1s-q-12-04', 'Queue', 'b-l1-stl-q-12', 4, '', '4. What is the time complexity of searching for an element in a Queue?', ''),
  ('l1s-q-12-05', 'Queue', 'b-l1-stl-q-12', 5, '', '5. What is the space complexity of a Queue containing `n` elements?', ''),
  ('l1s-q-12-06', 'Queue', 'b-l1-stl-q-12', 6, '', '6. What is the time complexity of inserting `n` elements into a Queue?', ''),
  ('l1s-q-12-07', 'Queue', 'b-l1-stl-q-12', 7, '', '7. What is the time complexity of processing all elements of a Queue?', ''),
  ('l1s-q-12-08', 'Queue', 'b-l1-stl-q-12', 8, '', '8. How do you add and remove elements from a Python Queue? **(Python-specific)**', ''),
  ('l1s-q-12-09', 'Queue', 'b-l1-stl-q-12', 9, '', '9. What is the time complexity of `append()` and `pop(0)` when using a Python list as a Queue? **(Python-specific)**', ''),
  ('l1s-q-12-10', 'Queue', 'b-l1-stl-q-12', 10, '', '10. How do you check whether a Python Queue is empty? **(Python-specific)', ''),
  -- Queue · 2.1
  ('l1s-q-21-1', 'Queue', 'b-l1-stl-q-21', 1, '', 'Queue operation', 'https://launchpad.ccbp.in/question/57e1254c-1da1-45b6-b5ba-d7656088fecc'),
  ('l1s-q-21-2', 'Queue', 'b-l1-stl-q-21', 2, '', 'Queue Reversal', 'https://launchpad.ccbp.in/question/9082d7a8-afe3-452a-ab3d-dfdac5cde02b'),
  ('l1s-q-21-3', 'Queue', 'b-l1-stl-q-21', 3, '', 'Queue using two stacks', 'https://launchpad.ccbp.in/question/570dbd7e-7d12-46e4-8469-fc3f9c4a897a'),
  -- Queue · 2.2
  ('l1s-q-22-1', 'Queue', 'b-l1-stl-q-22', 1, '', 'Time Needed to Buy Tickets', 'https://leetcode.com/problems/time-needed-to-buy-tickets/'),
  ('l1s-q-22-2', 'Queue', 'b-l1-stl-q-22', 2, '', 'Number of Students Unable to Eat Lunch', 'https://leetcode.com/problems/number-of-students-unable-to-eat-lunch'),
  ('l1s-q-22-3', 'Queue', 'b-l1-stl-q-22', 3, '', 'Number of Recent Calls', 'https://leetcode.com/problems/number-of-recent-calls/'),
  -- Queue · 3.1
  ('l1s-q-31-1', 'Queue', 'b-l1-stl-q-31', 1, '', 'Dota2Senate', 'https://launchpad.ccbp.in/question/038d1dae-273a-4d45-b8ad-f35f0c648868/'),
  ('l1s-q-31-2', 'Queue', 'b-l1-stl-q-31', 2, '', 'Cylinder', 'https://launchpad.ccbp.in/question/c5360b16-6bfa-43c8-9846-2318ddd67673/'),
  ('l1s-q-31-3', 'Queue', 'b-l1-stl-q-31', 3, '', 'Bank', 'https://launchpad.ccbp.in/question/bf78b58b-e660-4234-b549-077c5870d55b/'),
  -- Queue · 3.2
  ('l1s-q-32-1', 'Queue', 'b-l1-stl-q-32', 1, '', '1670. Design Front Middle Back Queue', 'https://leetcode.com/problems/design-front-middle-back-queue/description/'),
  ('l1s-q-32-2', 'Queue', 'b-l1-stl-q-32', 2, '', 'Deque STL', 'https://www.hackerrank.com/challenges/deque-stl/problem'),
  ('l1s-q-32-3', 'Queue', 'b-l1-stl-q-32', 3, '', 'Reveal Cards In Increasing Order', 'https://leetcode.com/problems/reveal-cards-in-increasing-order/'),
  ('l1s-q-32-4', 'Queue', 'b-l1-stl-q-32', 4, '', 'First Neg', 'https://www.geeksforgeeks.org/problems/first-negative-integer-in-every-window-of-size-k3345/1'),
  ('l1s-q-32-5', 'Queue', 'b-l1-stl-q-32', 5, '', 'Circular queue', 'https://leetcode.com/problems/design-circular-queue/description/')
) AS q(id, subtopic, block, pos, grp, title, url)
JOIN core.curriculum_blocks b ON b.id = q.block
ON CONFLICT (id) DO NOTHING;

-- ---------------------------------------------------------------- BONUS (earlier placeholders and old imports)

INSERT INTO core.curriculum_topics (level, name, position, required, created_by)
SELECT 1, 'BONUS', (SELECT COALESCE(max(position), 0) + 1 FROM core.curriculum_topics WHERE level = 1), false, 'soumya ranjan sahoo'
WHERE NOT EXISTS (SELECT 1 FROM core.curriculum_topics WHERE level = 1 AND lower(name) = 'bonus');

INSERT INTO core.curriculum_questions (id, level, topic, subtopic, step, title, source, url, notes, origin, created_by)
SELECT 'bonus-' || q.id, 1, 'BONUS', NULL, q.step, q.title, q.source, q.url, 'Was in STL › ' || COALESCE(q.subtopic, '-'), 'roadmap', 'soumya ranjan sahoo'
FROM core.curriculum_questions q
WHERE q.level = 1 AND q.topic = 'STL' AND q.created_by IN ('Dummy seed', 'Imported from the Interactions app')
ON CONFLICT (id) DO NOTHING;

UPDATE core.curriculum_questions SET archived = true
WHERE level = 1 AND topic = 'STL' AND created_by IN ('Dummy seed', 'Imported from the Interactions app') AND NOT archived;

COMMIT;
