-- Level 1 › String and Level 2 › Binary Search interaction sheets → Question Bank.
--
-- Agreed with the curriculum owner:
--   · two new steps for everyone: 1.3 "Theory: concept explanation & own example" and 4.2 "Hard tweaked
--     question" (the Question Bank hides them where a page has no questions on them; student progress uses
--     its own fixed step list, so it is unaffected);
--   · Binary Search gets two subtopics: "Binary search on 1D / 2D array" (the sheet's "1D, 2D": subtopic
--     names can't contain a comma, interactions store subtopics comma-separated) and "Binary Search on answers";
--   · each sheet's "Step 0" row, and the step times written in the Step column, are the note at the top of
--     the step's first block;
--   · the 1D/2D sheet's "Search Element in Rotated Sorted Array II" link was cut off in the sheet: added
--     without a link (fix it with Edit).
-- Everything else is the sheets' rows and pools word for word; launchpad links are stored as https://.
-- Line wraps inside a single cell (e.g. the hints) are joined. A title is one line; multi-line text is its body.
--
-- Also: the "Dummy seed" placeholders and old imported questions of Level 1 › String and Level 2 › Binary
-- Search move to their level's BONUS topic (copied, originals archived, so they can be restored).
--
-- Needs migration 20261127000001_curriculum_blocks. Safe to run again: fixed ids, ON CONFLICT DO NOTHING.
-- The change log records it as an Excel import ("String and Binary Search interaction sheets").
--   psql "$WEB_DATABASE_URL" -v ON_ERROR_STOP=1 -f platform/db/content/20261129_level1_string_level2_binary_search_sheets.sql

BEGIN;

SELECT set_config('app.source', 'excel', true),
       set_config('app.source_detail', 'String and Binary Search interaction sheets', true),
       set_config('app.actor_staff_id', COALESCE((SELECT id::text FROM core.staff WHERE lower(name) = 'soumya ranjan sahoo' LIMIT 1), ''), true),
       set_config('app.actor_name', 'soumya ranjan sahoo', true),
       set_config('app.actor_email', COALESCE((SELECT lower(email::text) FROM core.staff WHERE lower(name) = 'soumya ranjan sahoo' LIMIT 1), ''), true),
       set_config('app.actor_role', 'admin', true);

-- ---------------------------------------------------------------- structure: steps, subtopics

INSERT INTO core.curriculum_steps (code, label, created_by) VALUES
  ('1.3', 'Theory: concept explanation & own example', 'soumya ranjan sahoo'),
  ('4.2', 'Hard tweaked question', 'soumya ranjan sahoo')
ON CONFLICT (code) DO NOTHING;

INSERT INTO core.curriculum_subtopics (topic_id, name, position, created_by)
SELECT t.id, s.name, s.position, 'soumya ranjan sahoo'
FROM (VALUES ('Binary search on 1D / 2D array', 1), ('Binary Search on answers', 2)) AS s(name, position)
JOIN core.curriculum_topics t ON t.level = 2 AND t.name = 'Binary Search'
WHERE NOT EXISTS (SELECT 1 FROM core.curriculum_subtopics x WHERE x.topic_id = t.id AND lower(x.name) = lower(s.name));

-- ---------------------------------------------------------------- blocks (the sheets' rows)

INSERT INTO core.curriculum_blocks (id, level, topic_id, position, step, rating_step, pool_note, ask, hints, revisit, minutes, expectation, created_by)
SELECT b.id, b.level, t.id, b.position, b.step, b.rating_step, b.pool_note, b.ask, b.hints, b.revisit, b.minutes, b.expectation, 'soumya ranjan sahoo'
FROM (VALUES
  -- Level 1 › String
  ('b-l1-str-11', 1, 'String', 1, '1.1', 'Concept & Prerequisites', '', 'Pick 2 questions', 'NO hints are given', 'Mandatory to complete this step', '5 min',
   'A student at this level should be able to explain the concept in their own words, not just give definitions.'),
  ('b-l1-str-12', 1, 'String', 2, '1.2', 'Complexity & Reasoning', 'for all the below questions ask reason also? -', 'Pick any 2 question', 'NO hints are given', 'Mandatory to complete this step', '5 min',
   'Student should be able to identify and explain TC and provide the reasoning/proof behind the complexity. This distinguishes memorized complexity from actual understanding.'),
  ('b-l1-str-13', 1, 'String', 3, '1.3', 'Concept Explanation + own testCase / Example', '', 'Pick any 1 question', 'NO hints are given', 'Mandatory to complete this step', '5 min',
   'The student is expected to state the definition of the concept clearly and then explain it using their own example.'),
  ('b-l1-str-21', 1, 'String', 4, '2.1', 'easy - standard question', '',
   $t$Total 2
pick 1 Question from top 7
Pick other 1 from last 5$t$,
   'NO hints are given', 'Mandatory to complete this step', '20-25mins',
   'Student should solve both questions as per the agreed flow. If unable, stop and ask the student to revisit easy standard questions.'),
  ('b-l1-str-22', 1, 'String', 5, '2.2', 'easy - tweeked question', '', 'Pick any 1 question', $t$If need, one hint or two hints are given based on student's logic & progress$t$,
   $t$Not Mandatory to complete this step
(Depends on student level)$t$, '10-15mins',
   'Student should solve question as per the agreed flow. If unable, jump to medium standard one.'),
  ('b-l1-str-31', 1, 'String', 6, '3.1', 'medium standard question', '', 'Pick any 1 question', 'NO hints are given', 'Mandatory to complete this step', '20-25mins',
   'Student should solve question as per the agreed flow. If unable, stop and ask the student to revisit Medium-standard questions.'),
  ('b-l1-str-32', 1, 'String', 7, '3.2', 'medium tweeked question', '', 'Pick any 1 question', $t$If need, one hint or two hints are given based on student's logic & progress$t$,
   $t$NOT mandatory to answer this Question, can proceed to next step even if the student didnt answer
after the interaction ask the student to try solving that question before moving to next topic/subtopic$t$, '15-30mins',
   $t$Student should solve the question according to flow we decided
If not able to come with an approach after 10 min or if you think student is taking more time  - (suggest student to solve that question after the interaction)  move to  next level$t$),

  -- Level 2 › Binary Search › Binary search on 1D / 2D array
  ('b-l2-bs1-11', 2, 'Binary Search', 1, '1.1', 'Concept & Prerequisites',
   $t$Step 0 · NO theory based knowledge
Here Student is expected to answer all 1.1 questions
Mandatory to complete this step$t$,
   'Pick 4 questions', 'NO hints are given', 'Mandatory to complete this step', '',
   'A student at this level should be able to explain the concept in their own words, not just give definitions.'),
  ('b-l2-bs1-12a', 2, 'Binary Search', 2, '1.2', 'Complexity & Reasoning', '', 'Pick any 1 question', 'NO hints are given', 'Mandatory to complete this step', '',
   'Student should be able to identify and explain TC & SC and provide the reasoning/proof behind the complexity. This distinguishes memorized complexity from actual understanding.'),
  ('b-l2-bs1-12b', 2, 'Binary Search', 3, '1.2', '', '', 'Pick any 1 question', 'NO hints are given', '', '', ''),
  ('b-l2-bs1-13', 2, 'Binary Search', 4, '1.3', 'Concept Explanation + own testCase / Example', '', 'Pick any 1 question', 'NO hints are given', 'Mandatory to complete this step', '',
   'The student is expected to state the definition of the concept clearly and then explain it using their own example. For example, for the lower bound function, the student should define lower bound and then take an example such as [1, 2, 3, 3, 4, 5] with target 3, and explain which index the lower bound returns and why. using pen & paper'),
  ('b-l2-bs1-21', 2, 'Binary Search', 5, '2.1', 'easy - standard question', '', 'pick any 2', 'NO hints are given', 'Mandatory to complete this step', '',
   $t$Student should solve both the questions according to flow we decided
If not able to do so stop the interaction and ask him to revisit easy - standard questions$t$),
  ('b-l2-bs1-22', 2, 'Binary Search', 6, '2.2', 'easy - tweeked question', '', 'pick any 1', $t$If need, one hint or two hints are given based on student's logic & progress$t$, 'Mandatory to complete this step', '',
   $t$Student should solve the question according to flow we decided
If not able to do so stop the interaction and ask him to revisit easy - tweak questions$t$),
  ('b-l2-bs1-31', 2, 'Binary Search', 7, '3.1', '1D - medium standard question', '', 'pick any 1', 'NO hints are given', 'Mandatory to complete this step', '',
   $t$Student should solve the question according to flow we decided
If not able to do so stop the interaction and ask him to revisit 1D - medium - standard questions$t$),
  ('b-l2-bs1-32', 2, 'Binary Search', 8, '3.2', '1D - medium tweeked question', '', 'pick any 1', $t$If need, one hint or two hints are given based on student's logic & progress$t$,
   $t$NOT mandatory to answer this Question, can proceed to next step even if the student didnt answer
after the interaction ask the student to try solving that question before moving to next topic/subtopic$t$, '',
   $t$Student should solve the question according to flow we decided
If not able to come with an approach after 10 min or if you think student is taking more time  - (suggest student to solve that question after the interaction)  move to  next step (4.1)$t$),
  ('b-l2-bs1-41', 2, 'Binary Search', 9, '4.1', '2D - Medium standard question', '', 'pick any 1', 'NO hints are given', 'Mandatory to complete this step', '',
   $t$Student should solve the question according to flow we decided
If not able to do so stop the interaction and ask him to revisit 2D medium - standard questions$t$),
  ('b-l2-bs1-42', 2, 'Binary Search', 10, '4.2', '2D - Medium Tweeked question', '', 'pick any 1', $t$If need, one hint or two hints are given based on student's logic & progress$t$,
   $t$NOT mandatory to answer this Question, can proceed to next step even if the student didnt answer
after the interaction ask the student to try solving that question before moving to next topic/subtopic$t$, '',
   $t$Student should solve the question according to flow we decided
If not able to come with an approach after 10 min or if you think student is taking more time  - (suggest student to solve that question after the interaction)  move to  next step (4.1)$t$),

  -- Level 2 › Binary Search › Binary Search on answers
  ('b-l2-bs2-11', 2, 'Binary Search', 11, '1.1', 'Concept & Prerequisites',
   $t$Step 0 · NO theory based knowledge
Here Student is expected to answer all 1.1 questions.
Mandatory to complete this step
Student is given Grade 0, the interaction is STOPPED immediately, and the student must revisit the subtopic.

Step 1 · expected 20 mins$t$,
   'Pick 3  questions', 'NO hints are given', 'Mandatory to complete this step', '',
   'A student at this level should be able to explain the concept in their own words, not just give definitions. RED FLAG: student describes the binary search steps but cannot name the predicate / check function.'),
  ('b-l2-bs2-12', 2, 'Binary Search', 12, '1.2', 'Complexity & Reasoning', '', 'Pick any 1 question', 'NO hints are given', 'Mandatory to complete this step', '',
   'Student should be able to identify and explain TC & SC and provide the reasoning/proof behind the complexity. This distinguishes memorized complexity from actual understanding. Must know that TC = log(range) x cost of check, NOT log(n).'),
  ('b-l2-bs2-13', 2, 'Binary Search', 13, '1.3', 'Concept Explanation + own testCase / Example', '', 'Pick any 1 question', 'NO hints are given', 'Mandatory to complete this step', '',
   'The student is expected to give the correct output.'),
  ('b-l2-bs2-21', 2, 'Binary Search', 14, '2.1', 'easy - standard question (ask 2 questions from given pool)', 'Step 2 · expected 40 mins', 'pick any 1', 'NO hints are given', 'Mandatory to complete this step', '',
   'Student must follow the full flow: explain problem -> explain sample test cases -> state the answer range -> state the check function -> dry run on paper -> answer cross questions -> implement -> state TC & SC with reasoning.'),
  ('b-l2-bs2-22', 2, 'Binary Search', 15, '2.2', 'easy - tweeked question (ask 2 questions from given pool)', '', 'pick any 1', $t$If need, one hint or two hints are given based on student's logic & progress$t$, 'Mandatory to complete this step', '',
   $t$Student should recognise on their own that this is a Binary Search on Answers problem, and should be able to transfer the same skeleton to a NEW predicate. Hint 1: ask what they are searching over. Hint 2: ask what makes an answer 'valid'.$t$),
  ('b-l2-bs2-31', 2, 'Binary Search', 16, '3.1', 'medium standard question', '', 'pick any 1', 'NO hints are given', 'Mandatory to complete this step', '',
   'Same full flow as step 2. In addition the student should be able to prove the monotonicity of the predicate in one sentence, and handle overflow (use long long) where the range is large.'),
  ('b-l2-bs2-32', 2, 'Binary Search', 17, '3.2', 'medium tweeked question', '', 'pick any 1', $t$If need, one hint or two hints are given based on student's logic & progress$t$, 'NOT mandatory to answer this Question, can proceed to next step', '',
   'Even if the student cannot fully solve it, evaluate whether they could identify the pattern, define a correct search space, propose a check function, and respond to cross questions. That is enough to pass this sub step.'),
  ('b-l2-bs2-41', 2, 'Binary Search', 18, '4.1', 'hard standard question', '', 'pick any 1', $t$If need, one hint or two hints are given based on student's logic & progress$t$, 'NOT mandatory to answer this Question - attempt only if student has cleared Step 3 comfortably', '',
   'Student is expected to solve the chosen problem. The strongest signal of real understanding: handling the floating point variant correctly, and building a COUNTING based predicate (count of items <= X) rather than a greedy one.')
) AS b(id, level, topic, position, step, rating_step, pool_note, ask, hints, revisit, minutes, expectation)
JOIN core.curriculum_topics t ON t.level = b.level AND t.name = b.topic
ON CONFLICT (id) DO NOTHING;

-- ---------------------------------------------------------------- questions (the sheets' pools)

INSERT INTO core.curriculum_questions (id, level, topic, subtopic, step, title, source, url, notes, origin, created_by, block_id, pool_group, position, body)
SELECT q.id, b.level, t.name, q.subtopic, b.step, q.title, '', q.url, q.notes, 'roadmap', 'soumya ranjan sahoo', q.block, q.grp, q.pos, q.body
FROM (VALUES
  -- String · 1.1
  ('l1str-11-1', NULL, 'b-l1-str-11', 1, '', '1.What is a string? How is a string different from a character array in C++/Python?', '', '', ''),
  ('l1str-11-2', NULL, 'b-l1-str-11', 2, '', '2.How do you access a particular character in a string?', '', '', ''),
  ('l1str-11-3', NULL, 'b-l1-str-11', 3, '', '3.What is the difference between a substring and a subsequence?', '', '', ''),
  ('l1str-11-4', NULL, 'b-l1-str-11', 4, '', '4. How do you take string as a input in C++/Python?', '', '', ''),
  -- String · 1.2
  ('l1str-12-1', NULL, 'b-l1-str-12', 1, '', '1. What is the time complexity of visiting every character in a string of length n?', '', '', ''),
  ('l1str-12-2', NULL, 'b-l1-str-12', 2, '', '2. What is the time complexity of accessing a character using s[i]?', '', '', ''),
  ('l1str-12-3', NULL, 'b-l1-str-12', 3, '', '3. What is the time complexity of comparing two strings of length n in the worst case?', '', '', ''),
  ('l1str-12-4', NULL, 'b-l1-str-12', 4, '', '4. What is the time complexity of inserting a character at the beginning of a string?', '', '', ''),
  ('l1str-12-5', NULL, 'b-l1-str-12', 5, '', '5. What is the time complexity of finding the length of a C++ string using s.length()?', '', '', ''),
  ('l1str-12-6', NULL, 'b-l1-str-12', 6, '', '6. What is the time complexity of finding the length of a string in Python using len(s)?', '', '', ''),
  -- String · 1.3
  ('l1str-13-1', NULL, 'b-l1-str-13', 1, '', '1. Explain how you would check whether a string is a palindrome. Create your own test case and explain the process using pen and paper.', '', '', ''),
  ('l1str-13-2', NULL, 'b-l1-str-13', 2, '', '2. How you will print the frequency of each character of a string?. Take your own example.', '', '', ''),
  ('l1str-13-3', NULL, 'b-l1-str-13', 3, '', '3. Explain how you would reverse a string. Take your own example and demonstrate the process step-by-step.', '', '', ''),
  ('l1str-13-4', NULL, 'b-l1-str-13', 4, '', '4. Explain how you would count the number of vowels and consonants in a string. Create your own example and walk through it.', '', '', ''),
  -- String · 2.1
  ('l1str-21-01', NULL, 'b-l1-str-21', 1, '', '1. "Largest Odd Number in a String"', 'https://launchpad.ccbp.in/question/a04190bf-c2a9-4975-814f-a906afd10d80', '', ''),
  ('l1str-21-02', NULL, 'b-l1-str-21', 2, '', '2. "Alternate String Merge"', 'https://launchpad.ccbp.in/question/93035dd0-6b9c-11f0-adb7-325096b39f47', '', ''),
  ('l1str-21-03', NULL, 'b-l1-str-21', 3, '', '3. "Check if Phrase Exists in Document"', 'https://launchpad.ccbp.in/question/cba1267d-7557-4012-aae9-05d7739e7cb3', '', ''),
  ('l1str-21-04', NULL, 'b-l1-str-21', 4, '', '4. "Isomorphic Strings"', 'https://launchpad.ccbp.in/question/d0ca5bea-a00a-42b0-a88e-b7b452470773', '', ''),
  ('l1str-21-05', NULL, 'b-l1-str-21', 5, '', '5. "Case Normalization"', 'https://launchpad.ccbp.in/question/b91a472d-c46a-4f8b-9495-0b2d4f993390', '', ''),
  ('l1str-21-06', NULL, 'b-l1-str-21', 6, '', '6. "Delete Vowels"', 'https://launchpad.ccbp.in/question/957c52c4-fdef-473b-b98a-1a2ae8ff69f6', '', ''),
  ('l1str-21-07', NULL, 'b-l1-str-21', 7, '', '7. "Toggle Case"', 'https://launchpad.ccbp.in/question/aa25cabb-f3fc-4560-83de-34dc4b5f849a', '', ''),
  ('l1str-21-08', NULL, 'b-l1-str-21', 8, '', '8. "Longest Balanced Substring"', 'https://launchpad.ccbp.in/question/b92dc392-8ae4-4713-8f30-0469d1dd32ac', '', ''),
  ('l1str-21-09', NULL, 'b-l1-str-21', 9, '', '9. "Palindrome of a String"', 'https://launchpad.ccbp.in/question/ef1abce2-735c-425d-adb5-d8bd008daa9c', '', ''),
  ('l1str-21-10', NULL, 'b-l1-str-21', 10, '', '10. "Symmetric String"', 'https://launchpad.ccbp.in/question/0d3290cb-4357-4f4e-a137-19ffa4ed6697', '', ''),
  ('l1str-21-11', NULL, 'b-l1-str-21', 11, '', '11. "Palindromic Rearranged Concatenation"', 'https://launchpad.ccbp.in/question/953a562b-91ab-4e6c-b1f5-e04ab1eb2b92', '', ''),
  ('l1str-21-12', NULL, 'b-l1-str-21', 12, '', '12."Mirror-Safe Locker"', 'https://launchpad.ccbp.in/question/d14164dc-767e-4acd-8a3c-18a6e824a103', '', ''),
  -- String · 2.2
  ('l1str-22-1', NULL, 'b-l1-str-22', 1, '', 'https://launchpad.ccbp.in/question/5de6c352-dbf2-485d-9100-8e7f96a29ece', 'https://launchpad.ccbp.in/question/5de6c352-dbf2-485d-9100-8e7f96a29ece', '', ''),
  ('l1str-22-2', NULL, 'b-l1-str-22', 2, '', 'https://launchpad.ccbp.in/question/44351136-3e51-4391-8e2b-ffc9e626176e', 'https://launchpad.ccbp.in/question/44351136-3e51-4391-8e2b-ffc9e626176e', '', ''),
  ('l1str-22-3', NULL, 'b-l1-str-22', 3, '', 'https://launchpad.ccbp.in/question/b92dc392-8ae4-4713-8f30-0469d1dd32ac', 'https://launchpad.ccbp.in/question/b92dc392-8ae4-4713-8f30-0469d1dd32ac', '', ''),
  ('l1str-22-4', NULL, 'b-l1-str-22', 4, '', 'https://launchpad.ccbp.in/question/05ba0c74-a09d-4a22-b6cb-40f2c376d82b', 'https://launchpad.ccbp.in/question/05ba0c74-a09d-4a22-b6cb-40f2c376d82b', '', ''),
  ('l1str-22-5', NULL, 'b-l1-str-22', 5, '', 'https://launchpad.ccbp.in/question/28792be7-a174-48ef-932f-3137c2809256', 'https://launchpad.ccbp.in/question/28792be7-a174-48ef-932f-3137c2809256', '', ''),
  -- String · 3.1
  ('l1str-31-1', NULL, 'b-l1-str-31', 1, '', '1. Reverse Words in a String', 'https://launchpad.ccbp.in/question/7594e375-c522-4be6-bb40-221096c2bf4f', '', ''),
  ('l1str-31-2', NULL, 'b-l1-str-31', 2, '', '2. Longest Palindrome', 'https://launchpad.ccbp.in/question/e9fa2cce-61e1-4b07-8de6-18c5540fe5a4', '', ''),
  ('l1str-31-3', NULL, 'b-l1-str-31', 3, '', '3. Sort Characters by Frequency', 'https://launchpad.ccbp.in/question/13aac9c8-fa3f-4753-b02b-669f2f9f1623', '', ''),
  -- String · 3.2
  ('l1str-32-1', NULL, 'b-l1-str-32', 1, '', 'https://leetcode.com/problems/evaluate-the-bracket-pairs-of-a-string/description/?envType=daily-question&envId=2026-09-26', 'https://leetcode.com/problems/evaluate-the-bracket-pairs-of-a-string/description/?envType=daily-question&envId=2026-09-26', '', ''),
  ('l1str-32-2', NULL, 'b-l1-str-32', 2, '', 'https://leetcode.com/problems/integer-to-roman/description/?envType=problem-list-v2&envId=string', 'https://leetcode.com/problems/integer-to-roman/description/?envType=problem-list-v2&envId=string', '', ''),
  ('l1str-32-3', NULL, 'b-l1-str-32', 3, '', 'https://leetcode.com/problems/string-to-integer-atoi/description/?envType=problem-list-v2&envId=string', 'https://leetcode.com/problems/string-to-integer-atoi/description/?envType=problem-list-v2&envId=string', '', ''),
  ('l1str-32-4', NULL, 'b-l1-str-32', 4, '', 'https://leetcode.com/problems/longest-palindromic-substring/description/?envType=problem-list-v2&envId=string', 'https://leetcode.com/problems/longest-palindromic-substring/description/?envType=problem-list-v2&envId=string', '', ''),
  ('l1str-32-5', NULL, 'b-l1-str-32', 5, '', 'https://leetcode.com/problems/group-anagrams/description/?envType=problem-list-v2&envId=string', 'https://leetcode.com/problems/group-anagrams/description/?envType=problem-list-v2&envId=string', '', ''),

  -- Binary search on 1D / 2D array · 1.1
  ('l2bs1-11-00', 'Binary search on 1D / 2D array', 'b-l2-bs1-11', 1, '', 'Define Binary search ?', '', '', ''),
  ('l2bs1-11-01', 'Binary search on 1D / 2D array', 'b-l2-bs1-11', 2, '', '1. what is the primary condition for binary search', '', '', ''),
  ('l2bs1-11-02', 'Binary search on 1D / 2D array', 'b-l2-bs1-11', 3, '', '2. what is the time complexity & space complexity analysis of binary search', '', '', ''),
  ('l2bs1-11-03', 'Binary search on 1D / 2D array', 'b-l2-bs1-11', 4, '', '3. what is the difference between linear and binary search', '', '', ''),
  ('l2bs1-11-04', 'Binary search on 1D / 2D array', 'b-l2-bs1-11', 5, '', '4. can Binary search be applied on Descending Sorted Array', '', '', ''),
  ('l2bs1-11-05', 'Binary search on 1D / 2D array', 'b-l2-bs1-11', 6, '', '5.What are the three main variables used in binary search, and what does each represent?', '', '', ''),
  ('l2bs1-11-06', 'Binary search on 1D / 2D array', 'b-l2-bs1-11', 7, '', '6.How do you calculate mid safely to avoid integer overflow?', '', '', ''),
  ('l2bs1-11-07', 'Binary search on 1D / 2D array', 'b-l2-bs1-11', 8, '', '7.What is the difference between: while (low <= high) while (low < high) in binary search?', '', '',
   $t$7.What is the difference between:
while (low <= high)
while (low < high)
in binary search?$t$),
  ('l2bs1-11-08', 'Binary search on 1D / 2D array', 'b-l2-bs1-11', 9, '', '8.Why do we usually use low + (high - low) / 2 instead of (low + high) / 2?', '', '', ''),
  ('l2bs1-11-09', 'Binary search on 1D / 2D array', 'b-l2-bs1-11', 10, '', '9.In binary search, when the target is smaller than arr[mid], which half can be eliminated and why?', '', '', ''),
  ('l2bs1-11-10', 'Binary search on 1D / 2D array', 'b-l2-bs1-11', 11, '', '10.In binary search, when the target is greater than arr[mid], which half can be eliminated and why?', '', '', ''),
  ('l2bs1-11-11', 'Binary search on 1D / 2D array', 'b-l2-bs1-11', 12, '', '11.What happens if the target is not present in the array? How does binary search determine that?', '', '', ''),
  ('l2bs1-11-12', 'Binary search on 1D / 2D array', 'b-l2-bs1-11', 13, '', '12.What should binary search return if the target is not found?', '', '', ''),
  ('l2bs1-11-13', 'Binary search on 1D / 2D array', 'b-l2-bs1-11', 14, '', '13.Can binary search be applied if the array contains duplicate elements? Explain.', '', '', ''),
  ('l2bs1-11-14', 'Binary search on 1D / 2D array', 'b-l2-bs1-11', 15, '', '14.If an array contains duplicate elements, how can you find the first occurrence of a target?', '', '', ''),
  ('l2bs1-11-15', 'Binary search on 1D / 2D array', 'b-l2-bs1-11', 16, '', '15.Can binary search be applied to an array sorted in descending order? What changes in the logic?', '', '', ''),
  ('l2bs1-11-16', 'Binary search on 1D / 2D array', 'b-l2-bs1-11', 17, '', '16.What happens if the array is empty?', '', '', ''),
  -- 1D / 2D · 1.2 (first pool)
  ('l2bs1-12a-1', 'Binary search on 1D / 2D array', 'b-l2-bs1-12a', 1, '', '1.What is the Time Complexity of Binary Search?', '', '', ''),
  ('l2bs1-12a-2', 'Binary search on 1D / 2D array', 'b-l2-bs1-12a', 2, '', '2. Derive why it is O(log n).  -> (NOT mandatory to answer this Question, can proceed to next question / step)', '', '', ''),
  ('l2bs1-12a-3', 'Binary search on 1D / 2D array', 'b-l2-bs1-12a', 3, '', '3.Why does binary search have O(log N) time complexity? Explain using the reduction of the search space.', '', '',
   $t$3.Why does binary search have O(log N) time complexity? Explain using the reduction of the search space.
How many elements remain after:
1 iteration?
2 iterations?
3 iterations?
if the original array has N elements?$t$),
  -- 1D / 2D · 1.2 (second pool)
  ('l2bs1-12b-1', 'Binary search on 1D / 2D array', 'b-l2-bs1-12b', 1, '', '1. How many maximum comparisons are required to search for an element in an array of size n using Binary Search?', '', '', ''),
  ('l2bs1-12b-2', 'Binary search on 1D / 2D array', 'b-l2-bs1-12b', 2, '', '2. If an array contains 1,000,000 elements, approximately how many iterations can Binary Search take in the worst case?', '', '', ''),
  ('l2bs1-12b-3', 'Binary search on 1D / 2D array', 'b-l2-bs1-12b', 3, '', '3. If Binary Search takes at most 20 iterations in the worst case, what is the approximate maximum size of the array that can be searched?', '', '', ''),
  ('l2bs1-12b-4', 'Binary search on 1D / 2D array', 'b-l2-bs1-12b', 4, '', '4. If an array has n = 1024 elements, what is the maximum number of iterations Binary Search can take in the worst case?', '', '', ''),
  ('l2bs1-12b-5', 'Binary search on 1D / 2D array', 'b-l2-bs1-12b', 5, '', '5. An array has 16 elements. In the worst case, how many times can Binary Search divide the search space before at most one element remains?', '', '', ''),
  -- 1D / 2D · 1.3
  ('l2bs1-13-1', 'Binary search on 1D / 2D array', 'b-l2-bs1-13', 1, '', '1. Search element in a sorted array.', '', '', ''),
  ('l2bs1-13-2', 'Binary search on 1D / 2D array', 'b-l2-bs1-13', 2, '', '2. Lower bound defination with example.', '', '', ''),
  ('l2bs1-13-3', 'Binary search on 1D / 2D array', 'b-l2-bs1-13', 3, '', '3. Upper bound defination with example.', '', '', ''),
  -- 1D / 2D · 2.1
  ('l2bs1-21-1', 'Binary search on 1D / 2D array', 'b-l2-bs1-21', 1, '', 'Find Square root of N', 'https://learning.ccbp.in/question/0be3356e-b3f6-4548-aa63-941cb0d3e9e2', '', ''),
  ('l2bs1-21-2', 'Binary search on 1D / 2D array', 'b-l2-bs1-21', 2, '', 'Lower Bound', 'https://learning.ccbp.in/question/52828fa6-553b-4e73-bc25-af2b0440fd56', '', ''),
  ('l2bs1-21-3', 'Binary search on 1D / 2D array', 'b-l2-bs1-21', 3, '', 'Upper Bound', 'https://learning.ccbp.in/question/d15ee9dd-5780-4097-a3c5-c954802e2b82', '', ''),
  ('l2bs1-21-4', 'Binary search on 1D / 2D array', 'b-l2-bs1-21', 4, '', 'Number of Occurrences', 'https://learning.ccbp.in/question/6052e8bd-0b74-4df5-829e-3a747c8a06e2', '', ''),
  ('l2bs1-21-5', 'Binary search on 1D / 2D array', 'b-l2-bs1-21', 5, '', 'set insert position', 'https://learning.ccbp.in/question/79910f45-2a69-46db-a2b7-d2708f6a1225', '', ''),
  ('l2bs1-21-6', 'Binary search on 1D / 2D array', 'b-l2-bs1-21', 6, '', 'Product Price Index', 'https://learning.ccbp.in/question/c41d8219-3fc0-4943-9a46-3360909ed9b3', '', ''),
  -- 1D / 2D · 2.2
  ('l2bs1-22-1', 'Binary search on 1D / 2D array', 'b-l2-bs1-22', 1, '', 'https://leetcode.com/problems/first-bad-version/description/', 'https://leetcode.com/problems/first-bad-version/description/', '', ''),
  ('l2bs1-22-2', 'Binary search on 1D / 2D array', 'b-l2-bs1-22', 2, '', 'https://leetcode.com/problems/find-the-distance-value-between-two-arrays/description/', 'https://leetcode.com/problems/find-the-distance-value-between-two-arrays/description/', '', ''),
  ('l2bs1-22-3', 'Binary search on 1D / 2D array', 'b-l2-bs1-22', 3, '', 'https://codeforces.com/problemset/problem/1915/C', 'https://codeforces.com/problemset/problem/1915/C', '', ''),
  -- 1D / 2D · 3.1
  ('l2bs1-31-1', 'Binary search on 1D / 2D array', 'b-l2-bs1-31', 1, '', 'Find Peak Element', 'https://learning.ccbp.in/question/d998706e-db49-48ed-8653-d11bdb35ab4e', '', ''),
  ('l2bs1-31-2', 'Binary search on 1D / 2D array', 'b-l2-bs1-31', 2, '', 'Find Peak Element II', 'https://learning.ccbp.in/question/8b3ced61-5149-42c2-ab57-48ba6589b7c8', '', ''),
  ('l2bs1-31-3', 'Binary search on 1D / 2D array', 'b-l2-bs1-31', 3, '', 'Search Element in Rotated Sorted Array', 'https://learning.ccbp.in/question/cf913137-5cda-450e-b060-7c472363a564', '', ''),
  ('l2bs1-31-4', 'Binary search on 1D / 2D array', 'b-l2-bs1-31', 4, '', 'Find Minimum in Rotated Sorted Array', 'https://learning.ccbp.in/question/49b70e38-d711-445e-81b2-5e111c1d52ee', '', ''),
  ('l2bs1-31-5', 'Binary search on 1D / 2D array', 'b-l2-bs1-31', 5, '', 'Search Element in Rotated Sorted Array II', '', 'Link in the sheet was cut off; add the full link with Edit.', ''),
  -- 1D / 2D · 3.2
  ('l2bs1-32-1', 'Binary search on 1D / 2D array', 'b-l2-bs1-32', 1, '', 'https://atcoder.jp/contests/abc312/tasks/abc312_c', 'https://atcoder.jp/contests/abc312/tasks/abc312_c', '', ''),
  ('l2bs1-32-2', 'Binary search on 1D / 2D array', 'b-l2-bs1-32', 2, '', 'https://codeforces.com/problemset/problem/1742/E', 'https://codeforces.com/problemset/problem/1742/E', '', ''),
  ('l2bs1-32-3', 'Binary search on 1D / 2D array', 'b-l2-bs1-32', 3, '', 'https://codeforces.com/problemset/problem/600/B', 'https://codeforces.com/problemset/problem/600/B', '', ''),
  ('l2bs1-32-4', 'Binary search on 1D / 2D array', 'b-l2-bs1-32', 4, '', 'https://codeforces.com/problemset/problem/978/C', 'https://codeforces.com/problemset/problem/978/C', '', ''),
  ('l2bs1-32-5', 'Binary search on 1D / 2D array', 'b-l2-bs1-32', 5, '', 'https://leetcode.com/problems/find-minimum-in-rotated-sorted-array/description/', 'https://leetcode.com/problems/find-minimum-in-rotated-sorted-array/description/', '', ''),
  -- 1D / 2D · 4.1
  ('l2bs1-41-1', 'Binary search on 1D / 2D array', 'b-l2-bs1-41', 1, '', 'Search in a 2D Sorted Matrix', 'https://learning.ccbp.in/question/20b2de78-30ec-45cd-9cbc-ac603799e37e', '', ''),
  ('l2bs1-41-2', 'Binary search on 1D / 2D array', 'b-l2-bs1-41', 2, '', 'Search in a 2D Sorted Matrix II', 'https://learning.ccbp.in/question/e5b0113e-2ae8-4f53-a2cd-65b76bb04a8c', '', ''),
  -- 1D / 2D · 4.2
  ('l2bs1-42-1', 'Binary search on 1D / 2D array', 'b-l2-bs1-42', 1, '', 'https://leetcode.com/problems/count-negative-numbers-in-a-sorted-matrix/description/', 'https://leetcode.com/problems/count-negative-numbers-in-a-sorted-matrix/description/', '', ''),
  ('l2bs1-42-2', 'Binary search on 1D / 2D array', 'b-l2-bs1-42', 2, '', 'https://codeforces.com/problemset/problem/1060/C', 'https://codeforces.com/problemset/problem/1060/C', '', ''),

  -- Binary Search on answers · 1.1
  ('l2bs2-11-1', 'Binary Search on answers', 'b-l2-bs2-11', 1, '', 'How is Binary Search on Answers different from normal Binary Search?', '', '', ''),
  ('l2bs2-11-2', 'Binary Search on answers', 'b-l2-bs2-11', 2, '', 'What keywords or problem patterns make you think of Binary Search on Answers?', '', '', ''),
  ('l2bs2-11-3', 'Binary Search on answers', 'b-l2-bs2-11', 3, '', 'What do we actually search on in Binary Search on Answers?', '', '', ''),
  ('l2bs2-11-4', 'Binary Search on answers', 'b-l2-bs2-11', 4, '', 'What is a search space? How do you define the low and high values?', '', '', ''),
  ('l2bs2-11-5', 'Binary Search on answers', 'b-l2-bs2-11', 5, '', 'What property must the search space have for Binary Search on Answers to work?', '', '', ''),
  ('l2bs2-11-6', 'Binary Search on answers', 'b-l2-bs2-11', 6, '', 'What is monotonicity? Explain it in the context of Binary Search on Answers.', '', '', ''),
  ('l2bs2-11-7', 'Binary Search on answers', 'b-l2-bs2-11', 7, '', 'How do you identify from a problem statement that Binary Search on Answers can be used?', '', '', ''),
  ('l2bs2-11-8', 'Binary Search on answers', 'b-l2-bs2-11', 8, '', 'Why is mid = lo + (hi - lo) / 2 preferred over mid = (lo + hi) / 2? -> Mandatory to ask; instructor should explain if not answered.', '', '', ''),
  -- on answers · 1.2
  ('l2bs2-12-1', 'Binary Search on answers', 'b-l2-bs2-12', 1, '', 'In Binary Search on Answers, if the possible answer lies between L and R, and the check() function takes O(N) time, what is the overall time complexity?', '', '', ''),
  ('l2bs2-12-2', 'Binary Search on answers', 'b-l2-bs2-12', 2, '', 'In Binary Search on Answers, the search space is from 1 to 10⁹, and each call to check() takes O(N) time. What is the overall time complexity?', '', '', ''),
  ('l2bs2-12-3', 'Binary Search on answers', 'b-l2-bs2-12', 3, '', 'Suppose Binary Search on Answers has a search range from 1 to 10¹⁸, and the check() function takes O(N) time. Approximately how many times can check() be called in the worst case?', '', '', ''),
  ('l2bs2-12-4', 'Binary Search on answers', 'b-l2-bs2-12', 4, '', 'In a Binary Search on Answers solution, the answer range is 1 to 10⁹ and the check() function uses O(1) extra space. What is the auxiliary space complexity of the complete solution?', '', '', ''),
  ('l2bs2-12-5', 'Binary Search on answers', 'b-l2-bs2-12', 5, '', 'A Binary Search on Answers solution performs O(log R) iterations, where R is the size of the answer range. If each check() takes O(N log N), what is the overall time complexity?', '', '', ''),
  ('l2bs2-12-6', 'Binary Search on answers', 'b-l2-bs2-12', 6, '', 'Why is Binary Search on Answers not simply O(log N)? What determines the number of binary-search iterations?', '', '', ''),
  ('l2bs2-12-7', 'Binary Search on answers', 'b-l2-bs2-12', 7, '', 'If the check() function takes O(N²) time and Binary Search performs O(log R) iterations, what is the overall time complexity?', '', '', ''),
  ('l2bs2-12-8', 'Binary Search on answers', 'b-l2-bs2-12', 8, '', 'If check() uses an additional array of size N, what will be the space complexity of the Binary Search on Answers solution?', '', '', ''),
  -- on answers · 1.3
  ('l2bs2-13-1', 'Binary Search on answers', 'b-l2-bs2-13', 1, '', '1. koko eating banans.', '', '',
   $t$1. koko eating banans. Same question will be asked in every interaction, but here instructor can change the test cases &
check if student gives the correct output with proper explanation with pen & paper work.$t$),
  -- on answers · 2.1
  ('l2bs2-21-1', 'Binary Search on answers', 'b-l2-bs2-21', 1, '', 'Find Square root of N', 'https://learning.ccbp.in/question/0be3356e-b3f6-4548-aa63-941cb0d3e9e2', '', ''),
  ('l2bs2-21-2', 'Binary Search on answers', 'b-l2-bs2-21', 2, '', 'Lower Bound', 'https://learning.ccbp.in/question/52828fa6-553b-4e73-bc25-af2b0440fd56', '', ''),
  ('l2bs2-21-3', 'Binary Search on answers', 'b-l2-bs2-21', 3, '', 'Upper Bound', 'https://learning.ccbp.in/question/d15ee9dd-5780-4097-a3c5-c954802e2b82', '', ''),
  ('l2bs2-21-4', 'Binary Search on answers', 'b-l2-bs2-21', 4, '', 'Number of Occurrences', 'https://learning.ccbp.in/question/6052e8bd-0b74-4df5-829e-3a747c8a06e2', '', ''),
  ('l2bs2-21-5', 'Binary Search on answers', 'b-l2-bs2-21', 5, '', 'set insert position', 'https://learning.ccbp.in/question/79910f45-2a69-46db-a2b7-d2708f6a1225', '', ''),
  ('l2bs2-21-6', 'Binary Search on answers', 'b-l2-bs2-21', 6, '', 'Product Price Index', 'https://learning.ccbp.in/question/c41d8219-3fc0-4943-9a46-3360909ed9b3', '', ''),
  -- on answers · 2.2
  ('l2bs2-22-1', 'Binary Search on answers', 'b-l2-bs2-22', 1, '', 'Valid Perfect Square - LeetCode Easy', 'https://leetcode.com/problems/valid-perfect-square/', '', ''),
  ('l2bs2-22-2', 'Binary Search on answers', 'b-l2-bs2-22', 2, '', 'Find the Smallest Divisor Given a Threshold - LeetCode Medium (easy for this pattern)', 'https://leetcode.com/problems/find-the-smallest-divisor-given-a-threshold/', '', ''),
  ('l2bs2-22-3', 'Binary Search on answers', 'b-l2-bs2-22', 3, '', 'Buy an Integer (ABC146 C) - AtCoder 300 pts', 'https://atcoder.jp/contests/abc146/tasks/abc146_c', '', ''),
  -- on answers · 3.1
  ('l2bs2-31-1', 'Binary Search on answers', 'b-l2-bs2-31', 1, '', 'Aggressive Cows', 'https://learning.ccbp.in/question/ddcdcddf-3a88-4f63-9b06-e59fbcf2b4a6', '', ''),
  ('l2bs2-31-2', 'Binary Search on answers', 'b-l2-bs2-31', 2, '', 'Monkey Eating Bananas', 'https://learning.ccbp.in/question/ba8c379d-2ca7-4dbb-b42f-0a3d0fba2afa', '', ''),
  ('l2bs2-31-3', 'Binary Search on answers', 'b-l2-bs2-31', 3, '', 'Minimum Capacity to Transport Parcels', 'https://learning.ccbp.in/question/23672106-566f-4ea1-9f5c-28e8c3cd4316', '', ''),
  ('l2bs2-31-4', 'Binary Search on answers', 'b-l2-bs2-31', 4, '', 'Bouquet Formation', 'https://learning.ccbp.in/question/09e03aad-a632-4bea-b3e9-415e6df78076', '', ''),
  ('l2bs2-31-5', 'Binary Search on answers', 'b-l2-bs2-31', 5, '', 'Painters Partition', 'https://learning.ccbp.in/question/91a364e6-ebb5-416f-a890-c224970c0ec9', '', ''),
  ('l2bs2-31-6', 'Binary Search on answers', 'b-l2-bs2-31', 6, '', 'Book Allocation', 'https://learning.ccbp.in/question/02db9453-f416-439d-afe2-bbcad53bede0', '', ''),
  -- on answers · 3.2
  ('l2bs2-32-1', 'Binary Search on answers', 'b-l2-bs2-32', 1, '', 'Magnetic Force Between Two Balls - LeetCode Medium', 'https://leetcode.com/problems/magnetic-force-between-two-balls/', '', ''),
  ('l2bs2-32-2', 'Binary Search on answers', 'b-l2-bs2-32', 2, '', 'Maximum Candies Allocated to K Children - LeetCode Medium', 'https://leetcode.com/problems/maximum-candies-allocated-to-k-children/', '', ''),
  ('l2bs2-32-3', 'Binary Search on answers', 'b-l2-bs2-32', 3, '', 'Minimum Limit of Balls in a Bag - LeetCode Medium', 'https://leetcode.com/problems/minimum-limit-of-balls-in-a-bag/', '', ''),
  ('l2bs2-32-4', 'Binary Search on answers', 'b-l2-bs2-32', 4, '', 'Minimum Speed to Arrive on Time - LeetCode Medium', 'https://leetcode.com/problems/minimum-speed-to-arrive-on-time/', '', ''),
  ('l2bs2-32-5', 'Binary Search on answers', 'b-l2-bs2-32', 5, '', 'Minimum Time to Complete Trips - LeetCode Medium (easy for this pattern)', 'https://leetcode.com/problems/minimum-time-to-complete-trips/', '', ''),
  -- on answers · 4.1
  ('l2bs2-41-1', 'Binary Search on answers', 'b-l2-bs2-41', 1, '', '3. Kth Smallest Number in Multiplication Table - LeetCode Hard', 'https://leetcode.com/problems/kth-smallest-number-in-multiplication-table/', '', ''),
  ('l2bs2-41-2', 'Binary Search on answers', 'b-l2-bs2-41', 2, '', '4. Find K-th Smallest Pair Distance - LeetCode Hard', 'https://leetcode.com/problems/find-k-th-smallest-pair-distance/', '', ''),
  ('l2bs2-41-3', 'Binary Search on answers', 'b-l2-bs2-41', 3, '', '5. Nth Magical Number - LeetCode Hard', 'https://leetcode.com/problems/nth-magical-number/', '', ''),
  ('l2bs2-41-4', 'Binary Search on answers', 'b-l2-bs2-41', 4, '', '6. Swim in Rising Water - LeetCode Hard', 'https://leetcode.com/problems/swim-in-rising-water/', '', ''),
  ('l2bs2-41-5', 'Binary Search on answers', 'b-l2-bs2-41', 5, '', '7. Ugly Number III - LeetCode Medium tag but rated 2039, behaves Hard', 'https://leetcode.com/problems/ugly-number-iii/', '', '')
) AS q(id, subtopic, block, pos, grp, title, url, notes, body)
JOIN core.curriculum_blocks b ON b.id = q.block
JOIN core.curriculum_topics t ON t.id = b.topic_id
ON CONFLICT (id) DO NOTHING;

-- ---------------------------------------------------------------- BONUS (earlier placeholders and old imports)

INSERT INTO core.curriculum_topics (level, name, position, required, created_by)
SELECT l.level, 'BONUS', (SELECT COALESCE(max(position), 0) + 1 FROM core.curriculum_topics WHERE level = l.level), false, 'soumya ranjan sahoo'
FROM (VALUES (1), (2)) AS l(level)
WHERE NOT EXISTS (SELECT 1 FROM core.curriculum_topics WHERE level = l.level AND lower(name) = 'bonus');

INSERT INTO core.curriculum_questions (id, level, topic, subtopic, step, title, source, url, notes, origin, created_by)
SELECT 'bonus-' || q.id, q.level, 'BONUS', NULL, q.step, q.title, q.source, q.url, 'Was in ' || q.topic || COALESCE(' › ' || q.subtopic, ''), 'roadmap', 'soumya ranjan sahoo'
FROM core.curriculum_questions q
WHERE ((q.level = 1 AND q.topic = 'String') OR (q.level = 2 AND q.topic = 'Binary Search'))
  AND q.created_by IN ('Dummy seed', 'Imported from the Interactions app')
ON CONFLICT (id) DO NOTHING;

UPDATE core.curriculum_questions SET archived = true
WHERE ((level = 1 AND topic = 'String') OR (level = 2 AND topic = 'Binary Search'))
  AND created_by IN ('Dummy seed', 'Imported from the Interactions app') AND NOT archived;

COMMIT;
