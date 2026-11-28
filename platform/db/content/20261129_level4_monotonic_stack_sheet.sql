-- Level 4 › Stack - Monotonic Stack interaction sheet → Question Bank.
--
-- One block per row of the sheet (1.1, 1.2, 1.3, 2.1, 2.2, 3.1, 3.2, 4.1, 4.2, 4.3), its columns as written;
-- questions word for word. As for the earlier sheets: the "Step 0" row (Prerequisite · Stack fundamentals)
-- is the note at the top of the 1.1 rules, with all its columns. Cell wrapping (line breaks in the middle of
-- a sentence) is joined; the hint lists keep their lines. Links: trailing commas and the
-- "utm_source=chatgpt.com" tag are left off. "Next Greater Element II  CCBP Launchpad" → title + source.
-- Step 4.3 (Hard advanced question) is new: added here.
--
-- Also: the "Dummy seed" placeholders of Level 4 › Stack - Monotonic Stack move to the Level 4 BONUS topic
-- (copied, originals archived, so they can be restored).
--
-- Needs migration 20261127000001_curriculum_blocks. Safe to run again: fixed ids, ON CONFLICT DO NOTHING.
-- The change log records it as an Excel import ("Monotonic Stack interaction sheet") by soumya ranjan sahoo.
--   psql "$WEB_DATABASE_URL" -v ON_ERROR_STOP=1 -f platform/db/content/20261129_level4_monotonic_stack_sheet.sql

BEGIN;

SELECT set_config('app.source', 'excel', true),
       set_config('app.source_detail', 'Monotonic Stack interaction sheet', true),
       set_config('app.actor_staff_id', COALESCE((SELECT id::text FROM core.staff WHERE lower(name) = 'soumya ranjan sahoo' LIMIT 1), ''), true),
       set_config('app.actor_name', 'soumya ranjan sahoo', true),
       set_config('app.actor_email', COALESCE((SELECT lower(email::text) FROM core.staff WHERE lower(name) = 'soumya ranjan sahoo' LIMIT 1), ''), true),
       set_config('app.actor_role', 'admin', true);

INSERT INTO core.curriculum_steps (code, label, created_by) VALUES
  ('1.3', 'Theory: concept explanation & own example', 'soumya ranjan sahoo'),
  ('4.2', 'Hard tweaked question', 'soumya ranjan sahoo'),
  ('4.3', 'Hard advanced question', 'soumya ranjan sahoo')
ON CONFLICT (code) DO NOTHING;

-- ---------------------------------------------------------------- blocks (the sheet's rows)

INSERT INTO core.curriculum_blocks (id, level, topic_id, position, step, rating_step, pool_note, ask, hints, revisit, minutes, expectation, created_by)
SELECT b.id, 4, t.id, b.position, b.step, b.rating_step, b.pool_note, b.ask, b.hints, b.revisit, b.minutes, b.expectation, 'soumya ranjan sahoo'
FROM (VALUES
  ('b-l4-mono-11', 1, '1.1', 'Understanding the monotonic stack pattern',
   $t$Step 0 · Prerequisite · Stack fundamentals
Introduction to stack, Stack Implementation using array, Balanced Parenthesis
Ask 2 questions or problems · No hints are given · 5 –10 minutes · Mandatory to complete this step
The student should understand LIFO, push, pop, top, and checking whether the stack is empty. They should be able to trace simple stack operations.$t$,
   'Pick any 4 questions from the pool below', 'No hints are given', 'Mandatory to complete this step', '8–10 minutes',
   'The student should explain the concepts in their own words, justify why the stack is useful, and distinguish a monotonic stack from an ordinary stack.'),
  ('b-l4-mono-12', 2, '1.2', 'Amortized complexity analysis', '', 'Pick any 2 question', 'No hints are given', 'Mandatory to complete this step', '5–7 minutes',
   'The student should identify time and space complexity and justify the analysis rather than merely memorizing it.'),
  ('b-l4-mono-13', 3, '1.3', 'Dry run, stack invariant and edge cases', '', 'Pick any 2 question', 'No hints are given', 'Mandatory to complete this step', '8–10 minutes',
   'The student should state the definition, choose a test case, demonstrate the stack operations on paper, produce the output, and justify the result.'),
  ('b-l4-mono-21', 4, '2.1', 'Basic one-dimensional monotonic stack', '', 'Pick any 2 problems from the pool', 'No hints are given', 'Mandatory to complete this step', '15–20 minutes per problem',
   'The student should explain the brute-force approach, identify the monotonic stack pattern, derive the stack invariant, implement the solution, handle edge cases, and state time and space complexity.'),
  ('b-l4-mono-22', 5, '2.2', 'Applying the monotonic stack pattern to a different problem statement', '', 'Pick any 1 problem',
   $t$Give 1–2 hints based on the student's reasoning

- Hint 1 — Conceptual: Help the student identify whether the problem requires a previous or next greater/smaller element.

- Hint 2 — Directional: Suggest scanning direction, storing indices, or maintaining an increasing/decreasing stack without giving the complete algorithm.$t$,
   'Not mandatory to finish during the interaction; the student should attempt it independently afterward', '10–15 minutes',
   'The student should identify the relationship between the new problem and Next Greater Element or Next Smaller Element, explain what each stack entry represents, and develop the approach. If no approach emerges after around 10 minutes, ask the student to revisit the foundational standard problems.'),
  ('b-l4-mono-31', 6, '3.1', '1D — Medium standard', '', 'Pick any 1 problem', 'No hints are given', 'Mandatory to complete this step', '20–30 minutes',
   'The student should derive an efficient stack-based approach, explain why elements are popped, justify the invariant, implement the solution, and analyze complexity. If unsuccessful, the student should revisit the easier standard problems.'),
  ('b-l4-mono-32', 7, '3.2', '1D — Medium tweaked', '', 'Pick any 1 problem', $t$Give 1–2 hints based on the student's approach; use up to 3–4 only when the problem warrants it$t$, 'Not mandatory to solve during the interaction', '20–30 minutes',
   'The student should identify the pattern, derive the solution independently, and analyze the complexity. If no viable approach emerges after roughly 10 minutes, ask the student to finish the problem afterward and proceed to the next stage.'),
  ('b-l4-mono-41', 8, '4.1', '2D — Medium standard:', '', 'Pick 1 problem', 'No hints are given', 'Mandatory to complete this step', '25–35 minutes',
   'The student should explain how each matrix row can be converted into histogram heights, apply the histogram solution, account for all rows, and analyze time and space complexity. If unable to solve, revisit Largest Rectangle in Histogram.'),
  ('b-l4-mono-42', 9, '4.2', '2D — Medium tweaked', '', 'Pick 1 problem', 'Give 1–2 hints if needed', 'Not mandatory to solve during the interaction', '25–35 minutes',
   'The student should recognize the connection to histograms, derive the row-wise height representation, and explain the solution. If unable to develop an approach after about 10 minutes, ask the student to solve it independently after the session.'),
  ('b-l4-mono-43', 10, '4.3', 'Hard - Advanced monotonic stack, greedy reasoning and combining patterns', '', 'Pick any 1 problem',
   $t$4–5 hints per problem, progressively revealed

Hint policy
- Hint 1 — Understanding: Ask the student to restate the problem and identify the required result.
- Hint 2 — Observation: Guide the student toward the ordering or relationship between elements.
- Hint 3 — Data structure: Suggest a monotonic stack, deque or greedy approach when appropriate.
- Hint 4 — Algorithm: Reveal the principal observation, processing order or invariant.
- Hint 5 — Near-solution: Give enough algorithmic direction to let the student implement the solution without providing the code.$t$,
   'Not mandatory for every student', '30–45 minutes',
   'The student should independently understand the problem, identify the relevant pattern, derive an efficient approach, justify the invariant and complexity, and implement the solution.')
) AS b(id, position, step, rating_step, pool_note, ask, hints, revisit, minutes, expectation)
JOIN core.curriculum_topics t ON t.level = 4 AND t.name = 'Stack - Monotonic Stack'
ON CONFLICT (id) DO NOTHING;

-- ---------------------------------------------------------------- questions (the sheet's pools)

INSERT INTO core.curriculum_questions (id, level, topic, subtopic, step, title, source, url, notes, origin, created_by, block_id, pool_group, position, body)
SELECT q.id, 4, 'Stack - Monotonic Stack', NULL, b.step, q.title, q.source, q.url, '', 'roadmap', 'soumya ranjan sahoo', q.block, '', q.pos, ''
FROM (VALUES
  -- 1.1
  ('l4mono-11-01', 'b-l4-mono-11', 1, '1) What is a monotonic stack? How is it different from a normal stack?', '', ''),
  ('l4mono-11-02', 'b-l4-mono-11', 2, '2) What is the difference between a monotonic increasing stack and a monotonic decreasing stack?', '', ''),
  ('l4mono-11-03', 'b-l4-mono-11', 3, '3) What do we mean when we say that the elements in a stack maintain a particular order?', '', ''),
  ('l4mono-11-04', 'b-l4-mono-11', 4, '4) What is the Next Greater Element problem? Explain with an example.', '', ''),
  ('l4mono-11-05', 'b-l4-mono-11', 5, '5) What is the Next Smaller Element problem? Explain with an example.', '', ''),
  ('l4mono-11-06', 'b-l4-mono-11', 6, '6) When should we consider using a monotonic stack instead of nested loops?', '', ''),
  ('l4mono-11-07', 'b-l4-mono-11', 7, '7) Why do we sometimes store indices in the stack instead of values?', '', ''),
  ('l4mono-11-08', 'b-l4-mono-11', 8, '8) While finding the Next Greater Element, why might we pop elements while the top value is less than or equal to the current value?', '', ''),
  ('l4mono-11-09', 'b-l4-mono-11', 9, '9) What is the invariant maintained by a monotonic increasing stack?', '', ''),
  ('l4mono-11-10', 'b-l4-mono-11', 10, '10) How do duplicate elements affect the choice between < and <= in the popping condition?', '', ''),
  ('l4mono-11-11', 'b-l4-mono-11', 11, '11) Can a monotonic stack be traversed from right to left? When is that useful?', '', ''),
  ('l4mono-11-12', 'b-l4-mono-11', 12, '12) What are the time and space complexities of a typical monotonic stack algorithm?', '', ''),
  ('l4mono-11-13', 'b-l4-mono-11', 13, '13) What should the algorithm return when no greater or smaller element exists?', '', ''),
  ('l4mono-11-14', 'b-l4-mono-11', 14, '14) Can a monotonic stack be used to calculate the Stock Span? Explain the basic idea.', '', ''),
  ('l4mono-11-15', 'b-l4-mono-11', 15, '15) Why can a nested while loop still produce an overall (O(N)) monotonic stack algorithm?', '', ''),
  -- 1.2
  ('l4mono-12-1', 'b-l4-mono-12', 1, '1. What is the time complexity of a typical monotonic stack algorithm?', '', ''),
  ('l4mono-12-2', 'b-l4-mono-12', 2, '2. Why is the time complexity often (O(N)), even when a while loop is nested inside a for loop?', '', ''),
  ('l4mono-12-3', 'b-l4-mono-12', 3, '3. Explain why every element is pushed at most once and popped at most once.', '', ''),
  ('l4mono-12-4', 'b-l4-mono-12', 4, '4. If there are (N) elements, what is the maximum number of successful pushes? What can we say about the total number of pops?', '', ''),
  ('l4mono-12-5', 'b-l4-mono-12', 5, '5. What is the auxiliary space complexity when we store indices in a stack?', '', ''),
  ('l4mono-12-6', 'b-l4-mono-12', 6, '6. Compare the brute-force approach for finding Next Greater Elements with the monotonic stack approach.', '', ''),
  ('l4mono-12-7', 'b-l4-mono-12', 7, '7. Can one iteration take (O(N)) time while the whole algorithm still runs in (O(N))? Explain.', '', ''),
  ('l4mono-12-8', 'b-l4-mono-12', 8, '8. If (N=10^6), why might an (O(N^2)) solution fail while an (O(N)) solution is feasible?', '', ''),
  -- 1.3
  ('l4mono-13-1', 'b-l4-mono-13', 1, '1. Explain Next Greater Element using the array [2, 1, 2, 4, 3]. Dry-run the stack and find the answer for every element.', '', ''),
  ('l4mono-13-2', 'b-l4-mono-13', 2, '2. Explain Next Smaller Element using [4, 2, 1, 5, 3]. Show when elements are popped.', '', ''),
  ('l4mono-13-3', 'b-l4-mono-13', 3, '3. Use the prices [100, 80, 60, 70, 60, 75, 85] to explain the Stock Span problem and the role of a stack.', '', ''),
  ('l4mono-13-4', 'b-l4-mono-13', 4, '4. Explain how a monotonic stack can find the first smaller element to the right of every array element.', '', ''),
  ('l4mono-13-5', 'b-l4-mono-13', 5, '5. Explain how duplicate values affect the output of Next Greater Element when the requirement is for a strictly greater element.', '', ''),
  ('l4mono-13-6', 'b-l4-mono-13', 6, '6. Take an increasing array and a decreasing array. Show how the stack behaves on each input.', '', ''),
  -- 2.1
  ('l4mono-21-1', 'b-l4-mono-21', 1, 'Next Greater Element', '', 'https://launchpad.ccbp.in/course?c_id=4c6731e8-536f-4925-8e12-71b5d9d345e1&s_id=c25d0e03-1f28-4bda-b76d-e477d0c786b7&t_id=682850c3-1be2-4b90-9fc8-77c155c35da4&q_id=a150d6da-0a35-46c0-be6f-d40659ccff97'),
  ('l4mono-21-2', 'b-l4-mono-21', 2, 'Next Greater Element II', 'CCBP Launchpad', 'https://launchpad.ccbp.in/course?c_id=4c6731e8-536f-4925-8e12-71b5d9d345e1&s_id=5f6f2173-5bce-4a8c-b857-447621c2407f&t_id=682850c3-1be2-4b90-9fc8-77c155c35da4&q_id=7c1e9f1d-dffa-4690-83b0-ae69ef5e0d31'),
  ('l4mono-21-3', 'b-l4-mono-21', 3, 'Stock Span', '', 'https://launchpad.ccbp.in/course?c_id=4c6731e8-536f-4925-8e12-71b5d9d345e1&s_id=5f6f2173-5bce-4a8c-b857-447621c2407f&t_id=682850c3-1be2-4b90-9fc8-77c155c35da4&q_id=710ffc08-3649-41c1-b860-abff518f8bcf'),
  -- 2.2
  ('l4mono-22-1', 'b-l4-mono-22', 1, 'Final Prices with Special Discount in a Shop', '', 'https://leetcode.com/problems/final-prices-with-a-special-discount-in-a-shop/description/?envType=problem-list-v2&envId=stack'),
  ('l4mono-22-2', 'b-l4-mono-22', 2, 'Nearest Smaller Element', '', 'https://www.interviewbit.com/problems/nearest-smaller-element/'),
  ('l4mono-22-3', 'b-l4-mono-22', 3, 'Daily Temperatures', '', 'https://leetcode.com/problems/daily-temperatures/description/'),
  -- 3.1
  ('l4mono-31-1', 'b-l4-mono-31', 1, 'Remove K Digits', '', 'https://launchpad.ccbp.in/course?c_id=4c6731e8-536f-4925-8e12-71b5d9d345e1&s_id=c25d0e03-1f28-4bda-b76d-e477d0c786b7&t_id=682850c3-1be2-4b90-9fc8-77c155c35da4&q_id=44bb21d4-ca1e-41cf-9b53-7b21ff39fc62'),
  ('l4mono-31-2', 'b-l4-mono-31', 2, 'Summing Ranges within Subarrays', '', 'https://launchpad.ccbp.in/course?c_id=4c6731e8-536f-4925-8e12-71b5d9d345e1&s_id=c25d0e03-1f28-4bda-b76d-e477d0c786b7&t_id=682850c3-1be2-4b90-9fc8-77c155c35da4&q_id=44bb21d4-ca1e-41cf-9b53-7b21ff39fc62'),
  ('l4mono-31-3', 'b-l4-mono-31', 3, 'Sum of Minimums of Subarrays', '', 'https://launchpad.ccbp.in/course?c_id=4c6731e8-536f-4925-8e12-71b5d9d345e1&s_id=5f6f2173-5bce-4a8c-b857-447621c2407f&t_id=682850c3-1be2-4b90-9fc8-77c155c35da4&q_id=31bdbd8f-de2c-4794-b20e-232d3d61ae69'),
  ('l4mono-31-4', 'b-l4-mono-31', 4, 'Largest Rectangle in Histogram', '', 'https://launchpad.ccbp.in/course?c_id=4c6731e8-536f-4925-8e12-71b5d9d345e1&s_id=c25d0e03-1f28-4bda-b76d-e477d0c786b7&t_id=682850c3-1be2-4b90-9fc8-77c155c35da4&q_id=3cd39e61-49e4-416a-ad6a-51364826dd85'),
  ('l4mono-31-5', 'b-l4-mono-31', 5, 'Trapping Rain Water', '', 'https://launchpad.ccbp.in/course?c_id=4c6731e8-536f-4925-8e12-71b5d9d345e1&s_id=c25d0e03-1f28-4bda-b76d-e477d0c786b7&t_id=682850c3-1be2-4b90-9fc8-77c155c35da4&q_id=3abb86d8-dd17-4582-8113-095a561cd0af'),
  -- 3.2
  ('l4mono-32-1', 'b-l4-mono-32', 1, 'Daily Temperatures', '', 'https://leetcode.com/problems/daily-temperatures/description/'),
  ('l4mono-32-2', 'b-l4-mono-32', 2, 'Remove Duplicate Letter', '', 'https://leetcode.com/problems/remove-duplicate-letters/description/?envType=problem-list-v2&envId=monotonic-stack'),
  ('l4mono-32-3', 'b-l4-mono-32', 3, '132 Pattern', '', 'https://leetcode.com/problems/132-pattern/description/?envType=problem-list-v2&envId=monotonic-stack'),
  ('l4mono-32-4', 'b-l4-mono-32', 4, 'Shortest Unsorted Continuous Subarray', '', 'https://leetcode.com/problems/shortest-unsorted-continuous-subarray/description/?envType=problem-list-v2&envId=monotonic-stack'),
  ('l4mono-32-5', 'b-l4-mono-32', 5, 'Max Chunks to Make Sorted II', '', 'https://leetcode.com/problems/max-chunks-to-make-sorted-ii/?envType=problem-list-v2&envId=monotonic-stack'),
  ('l4mono-32-6', 'b-l4-mono-32', 6, 'Car Fleet', '', 'https://leetcode.com/problems/car-fleet/?envType=problem-list-v2&envId=monotonic-stack'),
  ('l4mono-32-7', 'b-l4-mono-32', 7, 'Online Stock Span', '', 'https://leetcode.com/problems/online-stock-span/description/?envType=problem-list-v2&envId=monotonic-stack'),
  ('l4mono-32-8', 'b-l4-mono-32', 8, 'Beautiful Towers II', '', 'https://leetcode.com/problems/beautiful-towers-ii/?envType=problem-list-v2&envId=monotonic-stack'),
  ('l4mono-32-9', 'b-l4-mono-32', 9, 'Make Array Non-decreasing', '', 'https://leetcode.com/problems/make-array-non-decreasing/description/?envType=problem-list-v2&envId=monotonic-stack'),
  -- 4.1
  ('l4mono-41-1', 'b-l4-mono-41', 1, 'Maximal Unit Rectangle Discovery', '', 'https://launchpad.ccbp.in/course?c_id=4c6731e8-536f-4925-8e12-71b5d9d345e1&s_id=5f6f2173-5bce-4a8c-b857-447621c2407f&t_id=682850c3-1be2-4b90-9fc8-77c155c35da4&q_id=94a24862-5a27-448e-add8-d8cb06598c5c'),
  -- 4.2
  ('l4mono-42-1', 'b-l4-mono-42', 1, 'Maximal Rectangle', '', 'https://leetcode.com/problems/maximal-rectangle/description/'),
  -- 4.3
  ('l4mono-43-01', 'b-l4-mono-43', 1, 'Create Maximum Number', '', 'https://leetcode.com/problems/create-maximum-number/description/?envType=problem-list-v2&envId=monotonic-stack'),
  ('l4mono-43-02', 'b-l4-mono-43', 2, 'Odd Even Jump', '', 'https://leetcode.com/problems/odd-even-jump/description/?envType=problem-list-v2&envId=monotonic-stack'),
  ('l4mono-43-03', 'b-l4-mono-43', 3, 'Car Fleet II', '', 'https://leetcode.com/problems/car-fleet-ii/?envType=problem-list-v2&envId=monotonic-stack'),
  ('l4mono-43-04', 'b-l4-mono-43', 4, 'Maximum Score of a Good Subarray', '', 'https://leetcode.com/problems/maximum-score-of-a-good-subarray/?envType=problem-list-v2&envId=monotonic-stack'),
  ('l4mono-43-05', 'b-l4-mono-43', 5, 'Number of Visible People in a Queue', '', 'https://leetcode.com/problems/number-of-visible-people-in-a-queue/?envType=problem-list-v2&envId=monotonic-stack'),
  ('l4mono-43-06', 'b-l4-mono-43', 6, 'Sum of Total Strength of Wizards', '', 'https://leetcode.com/problems/sum-of-total-strength-of-wizards?envType=problem-list-v2&envId=monotonic-stack'),
  ('l4mono-43-07', 'b-l4-mono-43', 7, 'Subarray With Elements Greater Than Varying Threshold', '', 'https://leetcode.com/problems/subarray-with-elements-greater-than-varying-threshold/?envType=problem-list-v2&envId=monotonic-stack'),
  ('l4mono-43-08', 'b-l4-mono-43', 8, 'Apply Operations to Maximize Score', '', 'https://leetcode.com/problems/apply-operations-to-maximize-score/description/?envType=problem-list-v2&envId=monotonic-stack'),
  ('l4mono-43-09', 'b-l4-mono-43', 9, 'Find Building Where Alice and Bob Can Meet', '', 'https://leetcode.com/problems/find-building-where-alice-and-bob-can-meet/description/?envType=problem-list-v2&envId=monotonic-stack'),
  ('l4mono-43-10', 'b-l4-mono-43', 10, 'Minimum Operations to Make Array Equal to Target', '', 'https://leetcode.com/problems/minimum-operations-to-make-array-equal-to-target?envType=problem-list-v2&envId=monotonic-stack'),
  ('l4mono-43-11', 'b-l4-mono-43', 11, 'Count Non-decreasing Subarrays After K Operations', '', 'https://leetcode.com/problems/count-non-decreasing-subarrays-after-k-operations/?envType=problem-list-v2&envId=monotonic-stack'),
  ('l4mono-43-12', 'b-l4-mono-43', 12, 'Maximum and Minimum Sums of at Most Size K Subarrays', '', 'https://leetcode.com/problems/maximum-and-minimum-sums-of-at-most-size-k-subarrays/?envType=problem-list-v2&envId=monotonic-stack')
) AS q(id, block, pos, title, source, url)
JOIN core.curriculum_blocks b ON b.id = q.block
ON CONFLICT (id) DO NOTHING;

-- ---------------------------------------------------------------- BONUS (earlier placeholders and old imports)

INSERT INTO core.curriculum_topics (level, name, position, required, created_by)
SELECT 4, 'BONUS', (SELECT COALESCE(max(position), 0) + 1 FROM core.curriculum_topics WHERE level = 4), false, 'soumya ranjan sahoo'
WHERE NOT EXISTS (SELECT 1 FROM core.curriculum_topics WHERE level = 4 AND lower(name) = 'bonus');

INSERT INTO core.curriculum_questions (id, level, topic, subtopic, step, title, source, url, notes, origin, created_by)
SELECT 'bonus-' || q.id, 4, 'BONUS', NULL, q.step, q.title, q.source, q.url, 'Was in ' || q.topic || COALESCE(' › ' || q.subtopic, ''), 'roadmap', 'soumya ranjan sahoo'
FROM core.curriculum_questions q
WHERE q.level = 4 AND q.topic = 'Stack - Monotonic Stack' AND q.created_by IN ('Dummy seed', 'Imported from the Interactions app')
ON CONFLICT (id) DO NOTHING;

UPDATE core.curriculum_questions SET archived = true
WHERE level = 4 AND topic = 'Stack - Monotonic Stack' AND created_by IN ('Dummy seed', 'Imported from the Interactions app') AND NOT archived;

COMMIT;
