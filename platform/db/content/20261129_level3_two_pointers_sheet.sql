-- Level 3 › Two pointers / Sliding window interaction sheet → Question Bank.
--
-- The sheet has two sections, which become the topic's two subtopics: "Fixed and Variable Size" and
-- "Same Side & Opposite Ends". One block per row, its columns as written; questions word for word.
-- Placement (the rule agreed for sheets with shifted numbers): Theory → 1.1, Easy Standard → 2.1,
-- Easy Tweaked → 2.2, Medium Standard → 3.1, Medium Tweaked → 3.2, Hard Tweaked → 4.2; the sheet's label
-- stays on each block. Stray quote marks from the spreadsheet export and line wraps inside one sentence are
-- removed; questions listed without a link are added without one; links are stored as https://.
--
-- Also: the "Dummy seed" placeholders and old imported questions of this topic move to the Level 3 BONUS
-- topic (copied, originals archived, so they can be restored).
--
-- Needs migration 20261127000001_curriculum_blocks and step 4.2. Safe to run again: fixed ids, ON CONFLICT DO NOTHING.
-- The change log records it as an Excel import ("Two pointers / Sliding window interaction sheet") by soumya ranjan sahoo.
--   psql "$WEB_DATABASE_URL" -v ON_ERROR_STOP=1 -f platform/db/content/20261129_level3_two_pointers_sheet.sql

BEGIN;

SELECT set_config('app.source', 'excel', true),
       set_config('app.source_detail', 'Two pointers / Sliding window interaction sheet', true),
       set_config('app.actor_staff_id', COALESCE((SELECT id::text FROM core.staff WHERE lower(name) = 'soumya ranjan sahoo' LIMIT 1), ''), true),
       set_config('app.actor_name', 'soumya ranjan sahoo', true),
       set_config('app.actor_email', COALESCE((SELECT lower(email::text) FROM core.staff WHERE lower(name) = 'soumya ranjan sahoo' LIMIT 1), ''), true),
       set_config('app.actor_role', 'admin', true);

INSERT INTO core.curriculum_steps (code, label, created_by) VALUES ('4.2', 'Hard tweaked question', 'soumya ranjan sahoo')
ON CONFLICT (code) DO NOTHING;

INSERT INTO core.curriculum_subtopics (topic_id, name, position, created_by)
SELECT t.id, s.name, s.position, 'soumya ranjan sahoo'
FROM (VALUES ('Fixed and Variable Size', 1), ('Same Side & Opposite Ends', 2)) AS s(name, position)
JOIN core.curriculum_topics t ON t.level = 3 AND t.name = 'Two pointers / Sliding window'
WHERE NOT EXISTS (SELECT 1 FROM core.curriculum_subtopics x WHERE x.topic_id = t.id AND lower(x.name) = lower(s.name));

-- ---------------------------------------------------------------- blocks (the sheet's rows)

INSERT INTO core.curriculum_blocks (id, level, topic_id, position, step, rating_step, pool_note, ask, hints, revisit, minutes, expectation, created_by)
SELECT b.id, 3, t.id, b.position, b.step, b.rating_step, '', b.ask, b.hints, b.revisit, b.minutes, b.expectation, 'soumya ranjan sahoo'
FROM (VALUES
  -- Fixed and Variable Size
  ('b-l3-tp-fv-11', 1, '1.1', 'Theory (basic concept check)', 'Pick any 3 (out of 7)', 'NO Hints are given.', 'Mandatory to complete this step', '5 - 10 min all',
   $t$Student should explain the idea in simple words with a small example.
If not able to answer, stop the interaction and ask him to revisit the fixed-length theory before moving ahead.$t$),
  ('b-l3-tp-fv-21', 2, '2.1', 'Easy Standard', 'Pick 1 from each', 'NO Hints are given.', 'Mandatory to complete this step', '5-10 min each',
   $t$Student should solve both the questions according to flow we decided (fixed-length window logic).
If not able to do so stop the interaction and ask him to revisit easy - standard questions

Student should identify the concept of variable-size window and explain how the right pointer expands the window and the left pointer shrinks it based on the given condition. They should understand how to maintain the window's sum, count, or other required property while moving the pointers$t$),
  ('b-l3-tp-fv-22', 3, '2.2', 'Easy Tweaked', 'Pick any 1 ( according to students level )', $t$If need, one hint or two hints are given based on student's logic & progress$t$, 'Not Mandatory(depends on student level)', '10 min',
   'Even if the student is unable to solve it completely, we can continue the interaction to evaluate their problem-solving approach and understanding.'),
  ('b-l3-tp-fv-31', 4, '3.1', 'Medium Standard', 'Pick any 1 ( according to students level )', 'NO Hints are given.', 'Mandatory to complete this step', '15 min',
   $t$Student should solve the question according to flow we decided (fixed-length window logic).
If not able to do so stop the interaction and ask him to revisit medium - standard questions

Student should first discuss a brute-force approach, then derive the optimized variable-size sliding window approach. They should clearly explain the condition for expanding and shrinking the window and justify why moving the left pointer does not miss a possible answer. Expect the student to correctly maintain the window properties and handle edge cases.$t$),
  ('b-l3-tp-fv-32', 5, '3.2', 'Medium Tweaked',
   $t$Pick any 1
(based on student level of understanding)$t$,
   $t$If need, one hint or two hints are given based on student's logic & progress$t$,
   $t$Not mandatory to complete this step.
Ask if the student demonstrates strong understanding.
The student may proceed even without completing it.$t$, '20 min',
   'Even if the student is unable to solve it completely, we can continue the interaction to evaluate their problem-solving approach and understanding. If the student solves the problem independently, they should receive additional points.'),

  -- Same Side & Opposite Ends
  ('b-l3-tp-so-21', 6, '2.1', 'Easy Standard questions', 'Pick 1 from each', 'No hints.', 'Mandatory to complete this step', '10 min',
   $t$Explain pointer or window boundaries, when each pointer moves, and solve independently. If unable, stop and ask the student to revisit Easy Standard questions.

Student should compare or choose the two ends, explain when the left/right pointer moves, and implement both selected questions independently. If unable to solve, stop the interaction and ask the student to revisit Easy Standard questions.$t$),
  ('b-l3-tp-so-22', 7, '2.2', 'Easy Tweaked questions', 'Pick 1 based on understanding.', 'If needed, give 1–2 hints based on logic and progress.', 'Not Mandatory(depends on student level)', '10 min',
   $t$Expect a clear invariant and justified boundary update. If unfinished, continue assessing the approach and recommend revisiting after the interaction.

Expect the student to detect the first mismatch from the two ends and reason about skipping at most one character.
Even if the student cannot finish, continue to evaluate their approach and ask them to revisit this question after the interaction.$t$),
  ('b-l3-tp-so-31', 8, '3.1', 'Medium Standard questions', 'Pick any 1.', 'No hints.', 'Mandatory to complete this step', '15 min',
   'Discuss brute force, justify optimized pointer/window movement, and write correct code. For Container With Most Water, explain moving the shorter side. If unable, stop and ask the student to revisit Medium Standard questions.'),
  ('b-l3-tp-so-32', 9, '3.2', 'Medium Tweaked questions', 'Pick any 1 based on level and time.', 'If needed, give 1–2 hints based on logic and progress.', 'Not mandatory. Ask if student demonstrates strong understanding; may proceed without completing.', '20 min',
   $t$Maintain a valid sliding window, update counts or sums correctly, and explain why shrinking preserves correctness. Assess reasoning and dry run even if unfinished; rate higher for an independent optimized solution.

Student should independently explain why opposite-end processing is correct: count valid pairs with monotonic pointer movement, or validate mirrored character pairs under allowed changes.
Assess reasoning and dry run even if unfinished. Give a higher rating for an independent optimized solution.$t$),
  ('b-l3-tp-so-42', 10, '4.2', 'Hard Tweaked question', 'Pick 1 only if ready for an advanced problem.', 'If needed, give up to 2 progressive hints without revealing the full approach.', 'Not mandatory. Ask only if Medium Standard was completed independently.', '30 min',
   'Extend sorted two-pointer reasoning or maintain a precise frequency/constraint window, handle edge cases, and analyze complexity. If unfinished, continue progression and recommend practice.')
) AS b(id, position, step, rating_step, ask, hints, revisit, minutes, expectation)
JOIN core.curriculum_topics t ON t.level = 3 AND t.name = 'Two pointers / Sliding window'
ON CONFLICT (id) DO NOTHING;

-- ---------------------------------------------------------------- questions (the sheet's pools)

INSERT INTO core.curriculum_questions (id, level, topic, subtopic, step, title, source, url, notes, origin, created_by, block_id, pool_group, position, body)
SELECT q.id, 3, 'Two pointers / Sliding window', q.subtopic, b.step, q.title, '', q.url, '', 'roadmap', 'soumya ranjan sahoo', q.block, q.grp, q.pos, ''
FROM (VALUES
  -- Fixed and Variable Size · Theory (1.1)
  ('l3tp-fv-11-1', 'Fixed and Variable Size', 'b-l3-tp-fv-11', 1, '', '1. What is a subarray? Can you give an example of a subarray from [1, 2, 3, 4, 5]?', ''),
  ('l3tp-fv-11-2', 'Fixed and Variable Size', 'b-l3-tp-fv-11', 2, '', '2. What do you understand by the term "window" in an array? Can you explain it using a simple example?', ''),
  ('l3tp-fv-11-3', 'Fixed and Variable Size', 'b-l3-tp-fv-11', 3, '', '3. What is the Sliding Window technique? Why do we use it when solving array problems?', ''),
  ('l3tp-fv-11-4', 'Fixed and Variable Size', 'b-l3-tp-fv-11', 4, '', '4. What is the difference between a fixed-size window and a variable-size window? Can you give one example of each?', ''),
  ('l3tp-fv-11-5', 'Fixed and Variable Size', 'b-l3-tp-fv-11', 5, '', '5. Suppose we have an array [1, 2, 3, 4, 5] and a window of size 3. What will be the first window? What happens when we move it one position to the right?', ''),
  ('l3tp-fv-11-6', 'Fixed and Variable Size', 'b-l3-tp-fv-11', 6, '', $t$6. When we move a window one step forward, which element do we remove and which element do we add? How does this help us calculate the next window's sum without calculating everything again?$t$, ''),
  ('l3tp-fv-11-7', 'Fixed and Variable Size', 'b-l3-tp-fv-11', 7, '', '7. How many windows of size k can we form from an array of size n? What happens when k = n or k > n?', ''),
  -- Fixed and Variable Size · Easy Standard (2.1)
  ('l3tp-fv-21-1', 'Fixed and Variable Size', 'b-l3-tp-fv-21', 1, 'Fixed Size', '1. Maximum Average Tempearture', ''),
  ('l3tp-fv-21-2', 'Fixed and Variable Size', 'b-l3-tp-fv-21', 2, 'Fixed Size', '2. Repeat Orders in Range', ''),
  ('l3tp-fv-21-3', 'Fixed and Variable Size', 'b-l3-tp-fv-21', 3, 'Variable Size', '1) Count Good SubArrays.', ''),
  ('l3tp-fv-21-4', 'Fixed and Variable Size', 'b-l3-tp-fv-21', 4, 'Variable Size', '2) Subarray Product below k.', ''),
  ('l3tp-fv-21-5', 'Fixed and Variable Size', 'b-l3-tp-fv-21', 5, 'Variable Size', '3) Cookie Box Challenge', ''),
  -- Fixed and Variable Size · Easy Tweaked (2.2)
  ('l3tp-fv-22-1', 'Fixed and Variable Size', 'b-l3-tp-fv-22', 1, '', '1.Minimum Recolors to Get K Consecutive Black Blocks', ''),
  ('l3tp-fv-22-2', 'Fixed and Variable Size', 'b-l3-tp-fv-22', 2, '', '2. Substrings of Size Three with Distinct Characters', 'https://leetcode.com/problems/substrings-of-size-three-with-distinct-characters/description/'),
  ('l3tp-fv-22-3', 'Fixed and Variable Size', 'b-l3-tp-fv-22', 3, '', '3) Remove Duplicates from Sorted Array', 'https://leetcode.com/problems/remove-duplicates-from-sorted-array/'),
  -- Fixed and Variable Size · Medium Standard (3.1)
  ('l3tp-fv-31-1', 'Fixed and Variable Size', 'b-l3-tp-fv-31', 1, '', '1. Binary Arrays with sum K', 'https://launchpad.ccbp.in/course?c_id=19dc638e-41e6-4ea6-bb56-a9769b9ce991&q_id=1997bcb6-3fb1-411b-b54d-43f9ef9ffcc8&s_id=31c1bb53-5902-424d-a065-b6bab8c4c5f0&t_id=2b0aa4e7-f130-464e-8a98-34942945f017'),
  ('l3tp-fv-31-2', 'Fixed and Variable Size', 'b-l3-tp-fv-31', 2, '', '2. Substrings with all thre characters', 'https://launchpad.ccbp.in/course?c_id=19dc638e-41e6-4ea6-bb56-a9769b9ce991&q_id=8792a34a-585a-4080-9492-970a18845d4f&s_id=31c1bb53-5902-424d-a065-b6bab8c4c5f0&t_id=2b0aa4e7-f130-464e-8a98-34942945f017'),
  ('l3tp-fv-31-3', 'Fixed and Variable Size', 'b-l3-tp-fv-31', 3, '', '3. Radius Averages', ''),
  ('l3tp-fv-31-4', 'Fixed and Variable Size', 'b-l3-tp-fv-31', 4, '', '4. Max Points From Cards', ''),
  ('l3tp-fv-31-5', 'Fixed and Variable Size', 'b-l3-tp-fv-31', 5, '', '5. Maximum Satisfied Customers', ''),
  -- Fixed and Variable Size · Medium Tweaked (3.2)
  ('l3tp-fv-32-1', 'Fixed and Variable Size', 'b-l3-tp-fv-32', 1, '', '1. Mex Min (AtCoder ABC194 E)', ''),
  ('l3tp-fv-32-2', 'Fixed and Variable Size', 'b-l3-tp-fv-32', 2, '', '2. Maximum Number of Vowels in a Substring of Given Length', ''),
  ('l3tp-fv-32-3', 'Fixed and Variable Size', 'b-l3-tp-fv-32', 3, '', '3. Find All Anagrams in a String', ''),
  ('l3tp-fv-32-4', 'Fixed and Variable Size', 'b-l3-tp-fv-32', 4, '', '4) Boats to Save People', ''),
  ('l3tp-fv-32-5', 'Fixed and Variable Size', 'b-l3-tp-fv-32', 5, '', '5)  Maximum Erasure Value.', ''),
  ('l3tp-fv-32-6', 'Fixed and Variable Size', 'b-l3-tp-fv-32', 6, '', $t$6) Longest Subarray of 1's After Deleting One Element$t$, ''),

  -- Same Side & Opposite Ends · Easy Standard (2.1)
  ('l3tp-so-21-1', 'Same Side & Opposite Ends', 'b-l3-tp-so-21', 1, 'Same Side', '1.  Palindrome of a String', ''),
  ('l3tp-so-21-2', 'Same Side & Opposite Ends', 'b-l3-tp-so-21', 2, 'Same Side', '3. Maximum Average Temperature', ''),
  ('l3tp-so-21-3', 'Same Side & Opposite Ends', 'b-l3-tp-so-21', 3, 'Opposite Ends', '1.  Mirror-Safe Locker', ''),
  ('l3tp-so-21-4', 'Same Side & Opposite Ends', 'b-l3-tp-so-21', 4, 'Opposite Ends', '2. Artifact Game', ''),
  -- Same Side & Opposite Ends · Easy Tweaked (2.2)
  ('l3tp-so-22-1', 'Same Side & Opposite Ends', 'b-l3-tp-so-22', 1, '', '1. Minimum Skill Gap', 'https://launchpad.ccbp.in/question/d5767ca2-8a96-44f1-b677-3c890d8b38d8'),
  ('l3tp-so-22-2', 'Same Side & Opposite Ends', 'b-l3-tp-so-22', 2, '', '2. Repeat Orders in Range', 'https://launchpad.ccbp.in/question/ae79d2eb-5d31-4088-a384-902e8feb0dcc'),
  ('l3tp-so-22-3', 'Same Side & Opposite Ends', 'b-l3-tp-so-22', 3, '', '3. Symmetric String', 'https://launchpad.ccbp.in/question/0d3290cb-4357-4f4e-a137-19ffa4ed6697'),
  -- Same Side & Opposite Ends · Medium Standard (3.1)
  ('l3tp-so-31-1', 'Same Side & Opposite Ends', 'b-l3-tp-so-31', 1, '', '1. Container With Most Wate', 'https://launchpad.ccbp.in/question/3a15b74f-b45d-40c5-887a-5d188d94fdc2'),
  ('l3tp-so-31-2', 'Same Side & Opposite Ends', 'b-l3-tp-so-31', 2, '', '2. Three Sum', 'https://launchpad.ccbp.in/question/530b93fe-310b-46fe-9f5a-4eafb3ea5519'),
  ('l3tp-so-31-3', 'Same Side & Opposite Ends', 'b-l3-tp-so-31', 3, '', '3. Container With Most Water', 'https://launchpad.ccbp.in/question/3a15b74f-b45d-40c5-887a-5d188d94fdc2'),
  ('l3tp-so-31-4', 'Same Side & Opposite Ends', 'b-l3-tp-so-31', 4, '', '4. Max Points From Cards', 'https://launchpad.ccbp.in/question/765d4d46-d1fc-457f-8174-07369800caa3'),
  ('l3tp-so-31-5', 'Same Side & Opposite Ends', 'b-l3-tp-so-31', 5, '', '5. Maximum Satisfied Customers', 'https://launchpad.ccbp.in/question/6d090005-35a9-4e20-9184-0837126f0def'),
  ('l3tp-so-31-6', 'Same Side & Opposite Ends', 'b-l3-tp-so-31', 6, '', '6. Valid Passes Pairs', 'https://launchpad.ccbp.in/question/59e4638a-9e6f-422a-8046-ab631a67b074'),
  -- Same Side & Opposite Ends · Medium Tweaked (3.2)
  ('l3tp-so-32-01', 'Same Side & Opposite Ends', 'b-l3-tp-so-32', 1, '', '1. Radius Averages', 'https://launchpad.ccbp.in/question/956da2c2-b308-4628-b0ea-428262b33c5b'),
  ('l3tp-so-32-02', 'Same Side & Opposite Ends', 'b-l3-tp-so-32', 2, '', '2. Fruits & Baskets', 'https://launchpad.ccbp.in/question/26e595b6-d52b-48d9-81df-ab733e76ec95'),
  ('l3tp-so-32-03', 'Same Side & Opposite Ends', 'b-l3-tp-so-32', 3, '', '3. Max Consecutive Ones II', 'https://launchpad.ccbp.in/question/f1273238-a77c-4d9d-aff5-c8484bd04b7b'),
  ('l3tp-so-32-04', 'Same Side & Opposite Ends', 'b-l3-tp-so-32', 4, '', '4. Longest Repeating Character Replacement', 'https://launchpad.ccbp.in/question/24c28bb2-8fa7-47cb-8af8-10787a48a686'),
  ('l3tp-so-32-05', 'Same Side & Opposite Ends', 'b-l3-tp-so-32', 5, '', '5. Longest Substring with At Most K Distinct Chars', 'https://launchpad.ccbp.in/question/54af45a1-50b8-4e78-a5b6-63b557499ce8'),
  ('l3tp-so-32-06', 'Same Side & Opposite Ends', 'b-l3-tp-so-32', 6, '', '6. Subarray Product Below K', 'https://launchpad.ccbp.in/question/eda0bece-8569-43fc-9f61-b358823e2977'),
  ('l3tp-so-32-07', 'Same Side & Opposite Ends', 'b-l3-tp-so-32', 7, '', '7. Substrings with All Three Characters', 'https://launchpad.ccbp.in/question/8792a34a-585a-4080-9492-970a18845d4f'),
  ('l3tp-so-32-08', 'Same Side & Opposite Ends', 'b-l3-tp-so-32', 8, '', '8. Binary Arrays with Sum K', 'https://launchpad.ccbp.in/question/1997bcb6-3fb1-411b-b54d-43f9ef9ffcc8'),
  ('l3tp-so-32-09', 'Same Side & Opposite Ends', 'b-l3-tp-so-32', 9, '', '9. Valid Passes Pairs', 'https://launchpad.ccbp.in/question/59e4638a-9e6f-422a-8046-ab631a67b074'),
  ('l3tp-so-32-10', 'Same Side & Opposite Ends', 'b-l3-tp-so-32', 10, '', '10. Palindromic Code Message', 'https://launchpad.ccbp.in/question/28792be7-a174-48ef-932f-3137c2809256'),
  -- Same Side & Opposite Ends · Hard Tweaked (4.2)
  ('l3tp-so-42-1', 'Same Side & Opposite Ends', 'b-l3-tp-so-42', 1, '', '1. Four Sum', 'https://launchpad.ccbp.in/question/b0dd170f-ded6-4d76-a6bb-376e47486ac9'),
  ('l3tp-so-42-2', 'Same Side & Opposite Ends', 'b-l3-tp-so-42', 2, '', '2. Minimum Window Substring', 'https://launchpad.ccbp.in/question/165d0653-bebd-4d7a-bdb7-57f32f6cd85b'),
  ('l3tp-so-42-3', 'Same Side & Opposite Ends', 'b-l3-tp-so-42', 3, '', '3. Count Good Subarrays', 'https://launchpad.ccbp.in/question/a0a2924e-a788-458e-a450-6dbfce423255'),
  ('l3tp-so-42-4', 'Same Side & Opposite Ends', 'b-l3-tp-so-42', 4, '', '4. Cookie Box Challenge', 'https://launchpad.ccbp.in/question/da9f5e65-93d2-4f93-8b84-509d574d897e')
) AS q(id, subtopic, block, pos, grp, title, url)
JOIN core.curriculum_blocks b ON b.id = q.block
ON CONFLICT (id) DO NOTHING;

-- ---------------------------------------------------------------- BONUS (earlier placeholders and old imports)

INSERT INTO core.curriculum_topics (level, name, position, required, created_by)
SELECT 3, 'BONUS', (SELECT COALESCE(max(position), 0) + 1 FROM core.curriculum_topics WHERE level = 3), false, 'soumya ranjan sahoo'
WHERE NOT EXISTS (SELECT 1 FROM core.curriculum_topics WHERE level = 3 AND lower(name) = 'bonus');

INSERT INTO core.curriculum_questions (id, level, topic, subtopic, step, title, source, url, notes, origin, created_by)
SELECT 'bonus-' || q.id, 3, 'BONUS', NULL, q.step, q.title, q.source, q.url, 'Was in ' || q.topic || COALESCE(' › ' || q.subtopic, ''), 'roadmap', 'soumya ranjan sahoo'
FROM core.curriculum_questions q
WHERE q.level = 3 AND q.topic = 'Two pointers / Sliding window' AND q.created_by IN ('Dummy seed', 'Imported from the Interactions app')
ON CONFLICT (id) DO NOTHING;

UPDATE core.curriculum_questions SET archived = true
WHERE level = 3 AND topic = 'Two pointers / Sliding window' AND created_by IN ('Dummy seed', 'Imported from the Interactions app') AND NOT archived;

COMMIT;
