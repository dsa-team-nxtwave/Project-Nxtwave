-- Level 5 › Linked list › Singly Linked List interaction sheet → Question Bank.
--
-- Same mapping as the Doubly Linked List sheet (agreed 2026-11-29): a new subtopic "Singly Linked List",
-- the sheet's numbers moved onto the app's steps —
--   "1. introduction" and "1.1 psuedo questions"  → 1.1 (two blocks)
--   "2. time and space" (two rows)               → 1.2 (two blocks)
--   3.1 easy → 2.1 · 3.2 easy tweeked → 2.2 · 4.1 medium → 3.1 · 4.2 medium tweeked → 3.2
-- The rating label keeps the sheet's words without the number. Questions word for word; a question's title
-- is one line, and where the sheet's text runs over several lines (the code snippets) the full text is its
-- body (shown under "Show full question"). A pool's heading line ("logic or psuedo codes ->",
-- "Pointer manipulation: …") is the note at the top of that block's rules. Links: trailing spaces and the
-- "utm_source=chatgpt.com" tag are left off.
--
-- The Linked list "Dummy seed" placeholders were already moved to Level 5 BONUS by the Doubly Linked List
-- script; the same step is repeated here so either script can run first.
--
-- Needs migration 20261127000001_curriculum_blocks. Safe to run again: fixed ids, ON CONFLICT DO NOTHING.
-- The change log records it as an Excel import ("Singly Linked List interaction sheet") by soumya ranjan sahoo.
--   psql "$WEB_DATABASE_URL" -v ON_ERROR_STOP=1 -f platform/db/content/20261129_level5_singly_linked_list_sheet.sql

BEGIN;

SELECT set_config('app.source', 'excel', true),
       set_config('app.source_detail', 'Singly Linked List interaction sheet', true),
       set_config('app.actor_staff_id', COALESCE((SELECT id::text FROM core.staff WHERE lower(name) = 'soumya ranjan sahoo' LIMIT 1), ''), true),
       set_config('app.actor_name', 'soumya ranjan sahoo', true),
       set_config('app.actor_email', COALESCE((SELECT lower(email::text) FROM core.staff WHERE lower(name) = 'soumya ranjan sahoo' LIMIT 1), ''), true),
       set_config('app.actor_role', 'admin', true);

INSERT INTO core.curriculum_subtopics (topic_id, name, position, created_by)
SELECT t.id, 'Singly Linked List', 1, 'soumya ranjan sahoo'
FROM core.curriculum_topics t
WHERE t.level = 5 AND t.name = 'Linked list'
  AND NOT EXISTS (SELECT 1 FROM core.curriculum_subtopics x WHERE x.topic_id = t.id AND lower(x.name) = 'singly linked list');

-- ---------------------------------------------------------------- blocks (the sheet's rows)

INSERT INTO core.curriculum_blocks (id, level, topic_id, position, step, rating_step, pool_note, ask, hints, revisit, minutes, expectation, created_by)
SELECT b.id, 5, t.id, b.position, b.step, b.rating_step, b.pool_note, b.ask, b.hints, b.revisit, b.minutes, b.expectation, 'soumya ranjan sahoo'
FROM (VALUES
  ('b-l5-sll-11a', 11, '1.1', 'introduction (fundamental questions)', '',
   'pick any 5 - 6', 'zero', 'Mandatory to complete this step', '10 min',
   'we are expecting students to answer atleast 6 questions and need to answer fundamental'),
  ('b-l5-sll-11b', 12, '1.1', 'psuedo questions', 'logic or psuedo codes ->',
   'pick any 1', $t$If needed, one hint or two hints are given based on student's logic & progress$t$,
   $t$mandatory if student couldn't able to debugg it properly$t$, '5 - 10 min',
   'here students should able to tell the logic, dry run'),
  ('b-l5-sll-12a', 13, '1.2', 'time and space', $t$Pointer manipulation:
ask time and space:
What is the final list?$t$,
   $t$pick 1
ask for time and space complexity and watch how they are debugging it$t$,
   $t$If needed, one hint or two hints are given based on student's logic & progress$t$,
   'if student is having a little bit knowledge then move to next step', '5 min',
   'just observe how student is calculating the time and space complexity'),
  ('b-l5-sll-12b', 14, '1.2', 'time and space', '',
   $t$pick 1
ask for time and space complexity and watch how they are debugging it$t$,
   $t$If needed, one hint or two hints are given based on student's logic & progress$t$,
   'if student is having a little bit knowledge then move to next step', '5 min',
   'just observe how student is calculating the time and space complexity'),
  ('b-l5-sll-21', 15, '2.1', 'easy questions', '',
   'pick any 2', $t$If needed, one hint or two hints are given based on student's logic & progress$t$,
   'Mandatory to complete this step', '10 - 15 min',
   $t$Here sudent should write the correct with proper explanation;
If student is not able to solve, student needs to revist "3.1 - easy questions"
and stop the interaction$t$),
  ('b-l5-sll-22', 16, '2.2', 'easy tweeked', '',
   'pick 1', $t$If needed, one hint or two hints are given based on student's logic & progress$t$,
   'not mandatory just observe the student approach and correct him if he goes wrong anywhere', '10 - 15 min',
   'we are expecting student to tell the approach and able to write a pseudo code for it'),
  ('b-l5-sll-31', 17, '3.1', 'medium questions', '',
   'pick 1', $t$If needed, one hint or two hints are given based on student's logic & progress$t$,
   'not mandatory just observe the student approach and correct him if he goes wrong anywhere', '15 min',
   $t$Here sudent should write the correct with proper explanation;
If student is not able to solve, student needs to revist "1.3 - medium questions"
and stop the interaction$t$),
  ('b-l5-sll-32', 18, '3.2', 'medium tweeked', '',
   'pick 1', $t$If needed, one hint or two hints are given based on student's logic & progress$t$,
   'not mandatory just observe the student approach and correct him if he goes wrong anywhere', '15 min',
   $t$Here sudent should write the correct with proper explanation;
If student is not able to solve, student needs to revist "1.3 - medium questions"
and stop the interaction$t$)
) AS b(id, position, step, rating_step, pool_note, ask, hints, revisit, minutes, expectation)
JOIN core.curriculum_topics t ON t.level = 5 AND t.name = 'Linked list'
ON CONFLICT (id) DO NOTHING;

-- ---------------------------------------------------------------- questions (the sheet's pools)

INSERT INTO core.curriculum_questions (id, level, topic, subtopic, step, title, source, url, notes, origin, created_by, block_id, pool_group, position, body)
SELECT q.id, 5, 'Linked list', 'Singly Linked List', b.step, q.title, '', q.url, '', 'roadmap', 'soumya ranjan sahoo', q.block, '', q.pos, q.body
FROM (VALUES
  -- 1.1 · introduction (fundamental questions)
  ('l5sll-11a-01', 'b-l5-sll-11a', 1, '1. What is a Linked List?', '', ''),
  ('l5sll-11a-02', 'b-l5-sll-11a', 2, '2. Why do we need a Linked List when we already have arrays?', '', ''),
  ('l5sll-11a-03', 'b-l5-sll-11a', 3, '3. What is a node?', '', ''),
  ('l5sll-11a-04', 'b-l5-sll-11a', 4, '4. What is the head of a linked list?', '', ''),
  ('l5sll-11a-05', 'b-l5-sll-11a', 5, '5. What does head == NULL mean?', '', ''),
  ('l5sll-11a-06', 'b-l5-sll-11a', 6, '6. How do we identify the last node?', '', ''),
  ('l5sll-11a-07', 'b-l5-sll-11a', 7, '7. Are linked-list nodes stored in contiguous memory?', '', ''),
  ('l5sll-11a-08', 'b-l5-sll-11a', 8, '8. How would you initialize a node with value 10?', '', ''),
  ('l5sll-11a-09', 'b-l5-sll-11a', 9, '9. How do you traverse a linked list?', '', ''),
  ('l5sll-11a-10', 'b-l5-sll-11a', 10, '10. Why do we use a temporary pointer during traversal?', '', ''),
  ('l5sll-11a-11', 'b-l5-sll-11a', 11, '11. What happens if we lose the head pointer?', '', ''),
  ('l5sll-11a-12', 'b-l5-sll-11a', 12, '12. What are the different types of linked lists?', '', ''),
  ('l5sll-11a-13', 'b-l5-sll-11a', 13, '13. What is a singly linked list?', '', ''),
  ('l5sll-11a-14', 'b-l5-sll-11a', 14, '14. What is a doubly linked list?', '', ''),
  ('l5sll-11a-15', 'b-l5-sll-11a', 15, '15. What is the difference between singly and doubly linked lists?', '', ''),
  -- 1.1 · psuedo questions
  ('l5sll-11b-1', 'b-l5-sll-11b', 1, '1. How do you insert a node at the beginning?', '', ''),
  ('l5sll-11b-2', 'b-l5-sll-11b', 2, '2. How do you insert a node at the end?', '', ''),
  ('l5sll-11b-3', 'b-l5-sll-11b', 3, '3. How do we identify the last node?', '', ''),
  ('l5sll-11b-4', 'b-l5-sll-11b', 4, '4. What happens if we try to delete from an empty list?', '', ''),
  ('l5sll-11b-5', 'b-l5-sll-11b', 5, '5. How do you search for an element in a linked list?', '', ''),
  ('l5sll-11b-6', 'b-l5-sll-11b', 6, '6. Can we directly access the 5th element like an array?', '', ''),
  -- 1.2 · time and space (pointer manipulation)
  ('l5sll-12a-1', 'b-l5-sll-12a', 1, '1. newNode.next = head', '', $t$1. newNode.next = head
head = newNode

Given:

10 → 20 → 30
newNode = 5$t$),
  ('l5sll-12a-2', 'b-l5-sll-12a', 2, '2. What happens to the pointers?', '', $t$2. What happens to the pointers?

newNode.next = current.next
current.next = newNode

Given:

10 → 20 → 30
current = 20
newNode = 25$t$),
  ('l5sll-12a-3', 'b-l5-sll-12a', 3, '3. Delete a node', '', $t$3. Delete a node
previous = 20
previous.next = previous.next.next

Given:

10 → 20 → 30 → 40

ask for what will be the list after exicution$t$),
  -- 1.2 · time and space (code)
  ('l5sll-12b-1', 'b-l5-sll-12b', 1, 'temp = head', '', $t$temp = head

while temp != NULL:
    print(temp.data)
    temp = temp.next$t$),
  ('l5sll-12b-2', 'b-l5-sll-12b', 2, '2. count = 0', '', $t$2.
count = 0
temp = head

while temp != NULL:
    count++
    temp = temp.next$t$),
  ('l5sll-12b-3', 'b-l5-sll-12b', 3, '3. temp = head', '', $t$3.
temp = head

while temp != NULL:
    if temp.data == x:
        return true
    temp = temp.next

return false$t$),
  -- 2.1 (sheet 3.1 easy questions)
  ('l5sll-21-1', 'b-l5-sll-21', 1, '1. Middle of the Linked List', 'https://learning.ccbp.in/question/c35bd7fc-bfff-4ba5-bbfe-5f80149dd031', ''),
  ('l5sll-21-2', 'b-l5-sll-21', 2, '2. Delete Kth Node of the Linked List', 'https://learning.ccbp.in/question/16e3fa60-a0ab-4f06-a56b-d9524cb73882', ''),
  ('l5sll-21-3', 'b-l5-sll-21', 3, '3. Reverse a Linked List', 'https://learning.ccbp.in/question/1e493f3d-0c94-4b07-b317-ec76a34022ae', ''),
  -- 2.2 (sheet 3.2 easy tweeked)
  ('l5sll-22-1', 'b-l5-sll-22', 1, '1. Merge Two Sorted Linked Lists', 'https://learning.ccbp.in/question/5e68ec73-ef17-4785-a38c-a7cb376f8681', ''),
  ('l5sll-22-2', 'b-l5-sll-22', 2, '2. Remove Elements from linked List', 'https://leetcode.com/problems/remove-linked-list-elements/description/', ''),
  -- 3.1 (sheet 4.1 medium questions)
  ('l5sll-31-1', 'b-l5-sll-31', 1, '1. Find Start node of a cycle in a LinkedList', 'https://launchpad.ccbp.in/question/d286afd6-39c1-4808-a597-b761cf4a8893', ''),
  ('l5sll-31-2', 'b-l5-sll-31', 2, '2. Palindrome Linked List', 'https://launchpad.ccbp.in/question/fed5e038-3b5c-48aa-9332-92e8dca48dfa', ''),
  ('l5sll-31-3', 'b-l5-sll-31', 3, '3. Even and Odd Linked List', 'https://launchpad.ccbp.in/question/f341c8f2-897d-45a2-a85a-3a17ca12d60f', ''),
  ('l5sll-31-4', 'b-l5-sll-31', 4, '4. Sort Linked List', 'https://launchpad.ccbp.in/question/75de70f8-f643-43d2-8fc0-4e1b29e47a3a', ''),
  ('l5sll-31-5', 'b-l5-sll-31', 5, '5. Add two numbers', 'https://launchpad.ccbp.in/question/59ec352c-b4d8-4dd1-bfdb-6ad85190f198', ''),
  -- 3.2 (sheet 4.2 medium tweeked)
  ('l5sll-32-1', 'b-l5-sll-32', 1, '1. Remove Duplicates from Sorted List II', 'https://leetcode.com/problems/remove-duplicates-from-sorted-list-ii/', ''),
  ('l5sll-32-2', 'b-l5-sll-32', 2, '2. Split Linked List in Parts', 'https://leetcode.com/problems/split-linked-list-in-parts/', '')
) AS q(id, block, pos, title, url, body)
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
