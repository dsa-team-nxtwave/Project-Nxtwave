-- Level 1 › Maths interaction sheet → Question Bank (core.curriculum_blocks + core.curriculum_questions).
--
-- One block per row of the sheet (Digit Manipulation, LCM & GCD, Fast Exponentiation, Prime Numbers),
-- with its columns as written: rating label, revisit, how many to ask, hints, suggested time,
-- expectation & when to stop. Questions are the sheet's pools, word for word.
-- Placement (agreed with the curriculum owner): every subtopic follows the standard steps
-- 1.1 Theory · 2.1 Easy standard · 2.2 Easy tweaked · 3.1 Medium standard · 3.2 Medium tweaked; a row goes
-- to the step its name says (Digit Manipulation's sheet numbers its rows 1.1–2.2, they go to 2.1–3.2).
-- Theory rows keep their "Easy" / "Medium" parts as headings. launchpad links are stored as https://
-- (same pages; the Question Bank's edit form only accepts https). A question's title is one line;
-- multi-line text is its body ("Show full question").
--
-- Also: the 16 "Dummy seed" placeholders in Level 1 › Maths move to a Level 1 BONUS topic (copied,
-- originals archived, so they can be restored).
--
-- Needs migration 20261127000001_curriculum_blocks. Safe to run again: fixed ids, ON CONFLICT DO NOTHING.
-- The change log records it as an Excel import ("Level 1 Maths interaction sheet") by soumya ranjan sahoo.
--   psql "$WEB_DATABASE_URL" -v ON_ERROR_STOP=1 -f platform/db/content/20261128_level1_maths_sheet.sql

BEGIN;

SELECT set_config('app.source', 'excel', true),
       set_config('app.source_detail', 'Level 1 Maths interaction sheet', true),
       set_config('app.actor_staff_id', COALESCE((SELECT id::text FROM core.staff WHERE lower(name) = 'soumya ranjan sahoo' LIMIT 1), ''), true),
       set_config('app.actor_name', 'soumya ranjan sahoo', true),
       set_config('app.actor_email', COALESCE((SELECT lower(email::text) FROM core.staff WHERE lower(name) = 'soumya ranjan sahoo' LIMIT 1), ''), true),
       set_config('app.actor_role', 'admin', true);

-- ---------------------------------------------------------------- blocks (the sheet's rows)

INSERT INTO core.curriculum_blocks (id, level, topic_id, position, step, rating_step, pool_note, ask, hints, revisit, minutes, expectation, created_by)
SELECT b.id, 1, t.id, b.position, b.step, b.rating_step, '', b.ask, b.hints, b.revisit, b.minutes, b.expectation, 'soumya ranjan sahoo'
FROM (VALUES
  -- Digit Manipulation
  ('b-l1-math-dm-21', 1, '2.1', 'Easy Standard questions',
   $t$pick any 2.
(1st question from 1 to 4; 2nd question from 5 to 7)$t$,
   'NO Hints are given.', 'Mandatory to complete this step', '15-20',
   $t$Student should solve both the questions according to flow we decided
If not able to do so stop the interaction and ask him to revisit easy - standard questions$t$),
  ('b-l1-math-dm-22', 2, '2.2', 'Easy Tweaked questions',
   $t$Pick any 1
(based on student level of understading)$t$,
   $t$If need, one hint or two hints are given based on student's logic & progress$t$, 'Not Mandatory to complete this step', '10 - 15',
   'Even if the student is unable to solve it completely, we can continue the interaction to evaluate their problem-solving approach and understanding.'),
  ('b-l1-math-dm-31', 3, '3.1', 'Medium Standard questions',
   'Mandatory to Ask question.',
   'NO Hints are given.', 'Mandatory to complete this step', '15-20',
   $t$Student should solve given the questions according to flow we decided
If not able to do so stop the interaction and ask him to revisit medium - standard questions$t$),
  ('b-l1-math-dm-32', 4, '3.2', 'Medium Tweaked questions',
   $t$Pick any 1
(based on student level of understading)$t$,
   $t$If need, one hint or two hints are given based on student's logic & progress$t$,
   $t$NOT mandatory to answer this Question, Ask if you feel like stundent can have  capability.
can proceed to next step even if the student didnt answer
after the interaction ask the student to try solving that question before moving to next topic/subtopic$t$,
   '20-25',
   'Even if the student is unable to solve it completely, we can continue the interaction to evaluate their problem-solving approach and understanding. If the student solves the problem independently, they should receive additional points.'),

  -- LCM & GCD
  ('b-l1-math-lcm-11', 5, '1.1', 'Theory',
   $t$pick 1 questions from easy
pick 1 questions from medium$t$,
   $t$If need, one hint or two hints are given based on student's logic & progress$t$, 'Mandatory to complete this step', '6-14',
   'Here student should be able to explain the concepts correctly. If the student is unable to explain them clearly, he/she needs to revisit the Theory questions.'),
  ('b-l1-math-lcm-21', 6, '2.1', 'Easy Standard questions',
   $t$pick one Question from 1 to 4;
pick one Question from 5 to 8;$t$,
   $t$If need, one hint or two hints are given based on student's logic & progress$t$, 'Mandatory to complete this step', '15-20',
   'Here student should be able to clearly explain the logic and implement the same independently. If the student is unable to do so, he/she needs to revisit the 2.1 Easy Standard questions.'),
  ('b-l1-math-lcm-22', 7, '2.2', 'Easy Tweaked questions',
   'Pick any one',
   $t$If need, one hint or two hints are given based on student's logic & progress$t$, 'Mandatory to complete this step', '10-15',
   'Even if the student is unable to solve it completely, we can continue the interaction to evaluate their problem-solving approach and understanding.'),
  ('b-l1-math-lcm-31', 8, '3.1', 'Medium Standard questions',
   'Pick any one',
   $t$If need, one hint or two hints are given based on student's logic & progress$t$, 'Mandatory to complete this step', '20-25',
   'Here student should be able to clearly explain the logic and implement the same independently. If the student is unable to do so, he/she needs to revisit the Medium Standard questions.'),

  -- Fast Exponentiation
  ('b-l1-math-fe-11', 9, '1.1', '1. Theory',
   'pick any 1',
   $t$If need, one hint or two hints are given based on student's logic & progress$t$,
   $t$NOT Mandatory to complete this step.
can proceed to next step even if the student didnt answer
after the interaction ask the student to try solving that question before moving to next topic/subtopic$t$,
   '5-10',
   'Here student should be able to explain the concepts correctly.'),
  ('b-l1-math-fe-21', 10, '2.1', '2.1 easy standard question',
   'pick any 1',
   $t$If need, one hint or two hints are given based on student's logic & progress$t$, 'Mandatory to complete this step', '10 -15',
   'Here student should be able to clearly explain the logic and implement the same independently. If the student is unable to do so, he/she needs to revisit the 2.1 Easy Standard questions.'),
  ('b-l1-math-fe-22', 11, '2.2', '2.2 easy tweaked question',
   'pick any 1',
   $t$If need, one hint or two hints are given based on student's logic & progress$t$,
   $t$Not mandatory to complete this step.
Based on student understading this can be excluded$t$,
   '20-25',
   'Even if the student is unable to solve it completely, we can continue the interaction to evaluate their problem-solving approach and understanding.'),
  ('b-l1-math-fe-31', 12, '3.1', '3.1 medium standard question',
   'pick any 1',
   $t$If need, one hint or two hints are given based on student's logic & progress$t$, 'Mandatory to complete this step.', '20-25',
   'Here student should be able to clearly explain the logic and implement the same independently. If the student is unable to do so, he/she needs to revisit the 3.1 Medium Standard questions.'),
  ('b-l1-math-fe-32', 13, '3.2', '3.2 medium tweaked question',
   'pick any 1',
   $t$If need, one hint or two hints are given based on student's logic & progress$t$,
   $t$NOT Mandatory to complete this step.
can proceed to next step even if the student didnt answer
after the interaction ask the student to try solving that question before moving to next topic/subtopic$t$,
   '25-30',
   'Here student should be able to clearly explain the logic and implement it independently. Students who are able to do so will receive a higher rating.'),

  -- Prime Numbers
  ('b-l1-math-pr-11', 14, '1.1', 'Theory',
   'pick 1 from each section',
   $t$If need, one hint or two hints are given based on student's logic & progress$t$, 'Mandatory to complete this step', '5-10',
   $t$Should answer atleast 2 easy questions.
If not able to give medium theory answer don't stop the interaction.$t$),
  ('b-l1-math-pr-21', 15, '2.1', '2.1 Easy Standard questions',
   $t$Q4 is madatory.
Then pick any 1 more.$t$,
   $t$If need, one hint or two hints are given based on student's logic & progress$t$, 'Mandatory to complete this step', '15-20',
   'Here student should be able to clearly explain the logic and implement the same independently. If the student is unable to do so, he/she needs to revisit the 2.1 Easy Standard questions.'),
  ('b-l1-math-pr-22', 16, '2.2', '2.2 Easy Tweaked questions',
   $t$If answer all the easy standard.
Then Pick any 1.$t$,
   $t$If need, one hint or two hints are given based on student's logic & progress$t$,
   $t$NOT Mandatory to complete this step;
Based on student understading this can be excluded$t$,
   '15-20',
   'Even if the student is unable to solve it completely, we can continue the interaction to evaluate their problem-solving approach and understanding.'),
  ('b-l1-math-pr-31', 17, '3.1', '3.1 Medium Standard questions',
   'pick any 1',
   $t$If need, one hint or two hints are given based on student's logic & progress$t$, 'Mandatory to complete this step', '25-30',
   'Here student should be able to clearly explain the logic and implement the same independently. If the student is unable to do so, he/she needs to revisit the 3.1 Medium Standard questions.'),
  ('b-l1-math-pr-32', 18, '3.2', '3.2 Medium tweaked questions',
   'pick any 1',
   $t$If need, one hint or two hints are given based on student's logic & progress$t$,
   $t$NOT Mandatory to complete this step;
Based on student understading this can be excluded$t$,
   '25-30',
   'Here student should be able to clearly explain the logic and implement it independently. Students who are able to do so will receive a higher rating.')
) AS b(id, position, step, rating_step, ask, hints, revisit, minutes, expectation)
JOIN core.curriculum_topics t ON t.level = 1 AND t.name = 'Maths'
ON CONFLICT (id) DO NOTHING;

-- ---------------------------------------------------------------- questions (the sheet's pools)

INSERT INTO core.curriculum_questions (id, level, topic, subtopic, step, title, source, url, notes, origin, created_by, block_id, pool_group, position, body)
SELECT q.id, 1, 'Maths', q.subtopic, b.step, q.title, '', q.url, '', 'roadmap', 'soumya ranjan sahoo', q.block, q.grp, q.pos, q.body
FROM (VALUES
  -- Digit Manipulation · Easy Standard (2.1)
  ('l1m-dm-21-1', 'Digit Manipulation', 'b-l1-math-dm-21', 1, '', '1. Reverse A Number', 'https://launchpad.ccbp.in/question/187e414c-9cbd-41cb-920a-4982988a6a76', ''),
  ('l1m-dm-21-2', 'Digit Manipulation', 'b-l1-math-dm-21', 2, '', '2. Sum of Factorials of Digits', 'https://launchpad.ccbp.in/question/d43cec3f-040e-4ab3-9fbe-3d8cfe7dcad2', ''),
  ('l1m-dm-21-3', 'Digit Manipulation', 'b-l1-math-dm-21', 3, '', '3. Armstrong Number', 'https://launchpad.ccbp.in/question/c9a8751c-d829-4a31-b3df-67e3706a6c8d', ''),
  ('l1m-dm-21-4', 'Digit Manipulation', 'b-l1-math-dm-21', 4, '', '4. Harshad Number', 'https://launchpad.ccbp.in/question/615af212-d317-4f79-8bbf-7ace2ec91932', ''),
  ('l1m-dm-21-5', 'Digit Manipulation', 'b-l1-math-dm-21', 5, '', '5. Product of Digits', 'https://launchpad.ccbp.in/question/8e293697-c56a-4469-9ba1-62522529781a', ''),
  ('l1m-dm-21-6', 'Digit Manipulation', 'b-l1-math-dm-21', 6, '', '6. Closest Divisible Number', 'https://launchpad.ccbp.in/question/fe55583f-3188-4ece-9150-370891c968be', ''),
  ('l1m-dm-21-7', 'Digit Manipulation', 'b-l1-math-dm-21', 7, '', '7. Sum of Digits Until Single Digit', 'https://launchpad.ccbp.in/question/d0970157-d136-460b-8509-86c12d33c82f', ''),
  -- Digit Manipulation · Easy Tweaked (2.2)
  ('l1m-dm-22-1', 'Digit Manipulation', 'b-l1-math-dm-22', 1, '', '1. https://leetcode.com/problems/subtract-the-product-and-sum-of-digits-of-an-integer/description/', 'https://leetcode.com/problems/subtract-the-product-and-sum-of-digits-of-an-integer/description/', ''),
  ('l1m-dm-22-2', 'Digit Manipulation', 'b-l1-math-dm-22', 2, '', '2. https://leetcode.com/problems/check-divisibility-by-digit-sum-and-product/description/', 'https://leetcode.com/problems/check-divisibility-by-digit-sum-and-product/description/', ''),
  ('l1m-dm-22-3', 'Digit Manipulation', 'b-l1-math-dm-22', 3, '', '3. https://leetcode.com/problems/number-of-steps-to-reduce-a-number-to-zero/description/', 'https://leetcode.com/problems/number-of-steps-to-reduce-a-number-to-zero/description/', ''),
  -- Digit Manipulation · Medium Standard (3.1)
  ('l1m-dm-31-1', 'Digit Manipulation', 'b-l1-math-dm-31', 1, '', '1. Count Trailing Zeroes in Factorial', 'https://launchpad.ccbp.in/question/4e120487-5bf6-4b6d-9cb3-ce73e4f2c0b2', ''),
  -- Digit Manipulation · Medium Tweaked (3.2)
  ('l1m-dm-32-1', 'Digit Manipulation', 'b-l1-math-dm-32', 1, '', '1. https://atcoder.jp/contests/abc198/tasks/abc198_b', 'https://atcoder.jp/contests/abc198/tasks/abc198_b', ''),
  ('l1m-dm-32-2', 'Digit Manipulation', 'b-l1-math-dm-32', 2, '', '2. https://leetcode.com/problems/maximum-swap/description/', 'https://leetcode.com/problems/maximum-swap/description/', ''),
  ('l1m-dm-32-3', 'Digit Manipulation', 'b-l1-math-dm-32', 3, '', '3. https://codeforces.com/problemset/problem/1352/A', 'https://codeforces.com/problemset/problem/1352/A', ''),
  ('l1m-dm-32-4', 'Digit Manipulation', 'b-l1-math-dm-32', 4, '', '4. https://codeforces.com/contest/318/problem/A', 'https://codeforces.com/contest/318/problem/A', ''),
  ('l1m-dm-32-5', 'Digit Manipulation', 'b-l1-math-dm-32', 5, '', '5. https://leetcode.com/problems/add-to-array-form-of-integer/description/', 'https://leetcode.com/problems/add-to-array-form-of-integer/description/', ''),
  ('l1m-dm-32-6', 'Digit Manipulation', 'b-l1-math-dm-32', 6, '', '6. Given two positive integers a and b such that a ≤ b, find the last digit of ( b! / a! ), where ! denotes the factorial of a number. Return the last digit of the resulting value.', '',
   $t$6. Given two positive integers a and b such that a ≤ b, find the last digit of ( b! / a! ), where ! denotes the factorial of a number.
   Return the last digit of the resulting value.$t$),
  ('l1m-dm-32-7', 'Digit Manipulation', 'b-l1-math-dm-32', 7, '', '7. https://codeforces.com/problemset/problem/1553/A', 'https://codeforces.com/problemset/problem/1553/A', ''),

  -- LCM & GCD · Theory (1.1)
  ('l1m-lcm-11-1', 'LCM & GCD', 'b-l1-math-lcm-11', 1, 'Easy', '1) What is LCM ? (just defination)', '', ''),
  ('l1m-lcm-11-2', 'LCM & GCD', 'b-l1-math-lcm-11', 2, 'Easy', '2) What is GCD ? (just defination)', '', ''),
  ('l1m-lcm-11-3', 'LCM & GCD', 'b-l1-math-lcm-11', 3, 'Easy', '3) Mathematical Relation between LCM & GCD and any two number A & B?', '', ''),
  ('l1m-lcm-11-4', 'LCM & GCD', 'b-l1-math-lcm-11', 4, 'Medium', '4) What is the difference between HCF and LCM?', '', ''),
  ('l1m-lcm-11-5', 'LCM & GCD', 'b-l1-math-lcm-11', 5, 'Medium', '5) Can LCM ever be smaller than both numbers?', '', ''),
  ('l1m-lcm-11-6', 'LCM & GCD', 'b-l1-math-lcm-11', 6, 'Medium', '6) Can HCF ever be greater than either of the two numbers?', '', ''),
  ('l1m-lcm-11-7', 'LCM & GCD', 'b-l1-math-lcm-11', 7, 'Medium', '7) What is the HCF of two coprime numbers?', '', ''),
  ('l1m-lcm-11-8', 'LCM & GCD', 'b-l1-math-lcm-11', 8, 'Medium', '8) What is the LCM of two coprime numbers?', '', ''),
  -- LCM & GCD · Easy Standard (2.1)
  ('l1m-lcm-21-1', 'LCM & GCD', 'b-l1-math-lcm-21', 1, '', '1.LCM of Two Numbers', 'https://launchpad.ccbp.in/question/aa3d5960-fb80-4375-8618-3ef482e1df85', ''),
  ('l1m-lcm-21-2', 'LCM & GCD', 'b-l1-math-lcm-21', 2, '', '2.LCM of an Array', 'https://launchpad.ccbp.in/question/1d2ca38d-a3b3-476a-bafd-58e3b0f4275b', ''),
  ('l1m-lcm-21-3', 'LCM & GCD', 'b-l1-math-lcm-21', 3, '', '3. Finding the Greatest Common Divisor of Two Numbers', 'https://launchpad.ccbp.in/question/51aede46-bd5d-4352-b55b-710499110a25', ''),
  ('l1m-lcm-21-4', 'LCM & GCD', 'b-l1-math-lcm-21', 4, '', '4. GCD of an Array', 'https://launchpad.ccbp.in/course?c_id=0afb1b0f-7c8e-4a1e-a6d8-276698d13006&q_id=1d2ca38d-a3b3-476a-bafd-58e3b0f4275b&s_id=044a6ebd-583d-40b5-ba2b-1e443ec1baed&t_id=34e27d97-89e1-43a7-81c7-f1e155a0e91b', ''),
  ('l1m-lcm-21-5', 'LCM & GCD', 'b-l1-math-lcm-21', 5, '', '5. Minimum Sum', 'https://launchpad.ccbp.in/question/1b370fb8-cc07-4a35-b5ec-bb8624471736', ''),
  ('l1m-lcm-21-6', 'LCM & GCD', 'b-l1-math-lcm-21', 6, '', '6. Lcm hates Gcd', 'https://launchpad.ccbp.in/question/5700c03c-e42a-4fb7-a1ab-ab5847b55a7c', ''),
  ('l1m-lcm-21-7', 'LCM & GCD', 'b-l1-math-lcm-21', 7, '', '7.Treasure Chests Key', 'https://launchpad.ccbp.in/question/45c0656c-f8d0-42d0-9678-2f8243378eb8', ''),
  -- LCM & GCD · Easy Tweaked (2.2)
  ('l1m-lcm-22-1', 'LCM & GCD', 'b-l1-math-lcm-22', 1, '', '1) https://leetcode.com/problems/gcd-of-odd-and-even-sums/description/', 'https://leetcode.com/problems/gcd-of-odd-and-even-sums/description/', ''),
  ('l1m-lcm-22-2', 'LCM & GCD', 'b-l1-math-lcm-22', 2, '', '2) https://leetcode.com/problems/smallest-even-multiple/description/', 'https://leetcode.com/problems/smallest-even-multiple/description/', ''),
  -- LCM & GCD · Medium Standard (3.1)
  ('l1m-lcm-31-1', 'LCM & GCD', 'b-l1-math-lcm-31', 1, '', '1) https://leetcode.com/problems/maximum-subarray-with-equal-products/description/', 'https://leetcode.com/problems/maximum-subarray-with-equal-products/description/', ''),
  ('l1m-lcm-31-2', 'LCM & GCD', 'b-l1-math-lcm-31', 2, '', '2) https://leetcode.com/problems/number-of-subarrays-with-gcd-equal-to-k/description/', 'https://leetcode.com/problems/number-of-subarrays-with-gcd-equal-to-k/description/', ''),
  ('l1m-lcm-31-3', 'LCM & GCD', 'b-l1-math-lcm-31', 3, '', '3) https://leetcode.com/problems/number-of-subarrays-with-lcm-equal-to-k/description/', 'https://leetcode.com/problems/number-of-subarrays-with-lcm-equal-to-k/description/', ''),

  -- Fast Exponentiation · Theory (1.1)
  ('l1m-fe-11-1', 'Fast Exponentiation', 'b-l1-math-fe-11', 1, '', '1. Why do we need fast exponentiation when we already have the pow() function?', '', ''),
  ('l1m-fe-11-2', 'Fast Exponentiation', 'b-l1-math-fe-11', 2, '', '2. How many iterations are needed to calculate 2^{10} using fast exponentiation?', '', ''),
  -- Fast Exponentiation · Easy Standard (2.1)
  ('l1m-fe-21-1', 'Fast Exponentiation', 'b-l1-math-fe-21', 1, '', '1) calculate a^b using binary exponentiation; given a, b ( 1 <= a,b <= 10^9). and return ans % 1e9 + 7;', '', ''),
  ('l1m-fe-21-2', 'Fast Exponentiation', 'b-l1-math-fe-21', 2, '', '2) a is the first term of a Geometric Progression (GP), r is the common ratio. n is the position of the term. Your task is to calculate the n-th term of the GP.', '',
   $t$2) a is the first term of a Geometric Progression (GP),
r is the common ratio.
n is the position of the term.
Your task is to calculate the n-th term of the GP. Since the result can be very large, return the answer modulo 1000000007 (i.e. 109+ 7).

Constraints:
1 ≤ a, r, n ≤ 10^6$t$),
  -- Fast Exponentiation · Easy Tweaked (2.2)
  ('l1m-fe-22-1', 'Fast Exponentiation', 'b-l1-math-fe-22', 1, '', '1) https://codeforces.com/problemset/problem/742/A', 'https://codeforces.com/problemset/problem/742/A', ''),
  ('l1m-fe-22-2', 'Fast Exponentiation', 'b-l1-math-fe-22', 2, '', '2) https://codeforces.com/contest/130/problem/D', 'https://codeforces.com/contest/130/problem/D', ''),
  ('l1m-fe-22-3', 'Fast Exponentiation', 'b-l1-math-fe-22', 3, '', '3) https://codeforces.com/problemset/problem/630/A', 'https://codeforces.com/problemset/problem/630/A', ''),
  ('l1m-fe-22-4', 'Fast Exponentiation', 'b-l1-math-fe-22', 4, '', '4) https://codeforces.com/problemset/problem/630/C', 'https://codeforces.com/problemset/problem/630/C', ''),
  -- Fast Exponentiation · Medium Standard (3.1)
  ('l1m-fe-31-1', 'Fast Exponentiation', 'b-l1-math-fe-31', 1, '', '1) Implement Pow(x, n)', 'https://launchpad.ccbp.in/question/d4333c94-1fec-427b-bff0-c511649dccbc', ''),
  ('l1m-fe-31-2', 'Fast Exponentiation', 'b-l1-math-fe-31', 2, '', '2) Crystal Power', 'https://launchpad.ccbp.in/question/e35b950b-6aed-4eeb-9315-34364a66863c', ''),
  ('l1m-fe-31-3', 'Fast Exponentiation', 'b-l1-math-fe-31', 3, '', '3) Exponential', 'https://launchpad.ccbp.in/question/99916b7d-1352-4cdc-905c-8d3e87e38a49', ''),
  -- Fast Exponentiation · Medium Tweaked (3.2)
  ('l1m-fe-32-1', 'Fast Exponentiation', 'b-l1-math-fe-32', 1, '', '1) https://launchpad.ccbp.in/question/8bcbbad4-ad1d-4d97-9c1f-831336f3f861', 'https://launchpad.ccbp.in/question/8bcbbad4-ad1d-4d97-9c1f-831336f3f861', ''),
  ('l1m-fe-32-2', 'Fast Exponentiation', 'b-l1-math-fe-32', 2, '', '2) https://leetcode.com/problems/count-good-numbers/description/', 'https://leetcode.com/problems/count-good-numbers/description/', ''),
  ('l1m-fe-32-3', 'Fast Exponentiation', 'b-l1-math-fe-32', 3, '', '3. Problem Statement: Given three integers A, N, and M, calculate the sum: A + A*2 + A*2^2 + A*2^3 + ... + A*2^(N-1) Print the result modulo M.', '',
   $t$3. Problem Statement:
Given three integers A, N, and M, calculate the sum:

A + A*2 + A*2^2 + A*2^3 + ... + A*2^(N-1)

Print the result modulo M.

Constraints:
1 <= A <= 10^9
1 <= N <= 10^9
2 <= M <= 10^9

All input values are integers.$t$),
  ('l1m-fe-32-4', 'Fast Exponentiation', 'b-l1-math-fe-32', 4, '', '4) https://www.codechef.com/problems/RSIGNS', 'https://www.codechef.com/problems/RSIGNS', ''),

  -- Prime Numbers · Theory (1.1)
  ('l1m-pr-11-1', 'Prime Numbers', 'b-l1-math-pr-11', 1, 'Easy ->', '1.  What is the difference between a prime number and a composite number?', '', ''),
  ('l1m-pr-11-2', 'Prime Numbers', 'b-l1-math-pr-11', 2, 'Easy ->', '2. how do you check if a number is prime number using a for loop.', '', ''),
  ('l1m-pr-11-3', 'Prime Numbers', 'b-l1-math-pr-11', 3, 'Medium ->', '1. Explain the idea behind Sieve of eratosthenes Theroem ?', '', ''),
  ('l1m-pr-11-4', 'Prime Numbers', 'b-l1-math-pr-11', 4, 'Medium ->', '2. Time & space complexity of Sieve of eratosthenes Theroem ? WHY?', '', ''),
  ('l1m-pr-11-5', 'Prime Numbers', 'b-l1-math-pr-11', 5, 'Medium ->', '3. Why Till checking to Sqrt of N works for checking prime ?', '', ''),
  -- Prime Numbers · Easy Standard (2.1)
  ('l1m-pr-21-1', 'Prime Numbers', 'b-l1-math-pr-21', 1, '', '1. Check whether the number is prime or not. Expected TC -> O(N)', '', ''),
  ('l1m-pr-21-2', 'Prime Numbers', 'b-l1-math-pr-21', 2, '', '2. Check whether the number is prime or not. Expected TC -> O(sqrt(N))', '', ''),
  ('l1m-pr-21-3', 'Prime Numbers', 'b-l1-math-pr-21', 3, '', '3. Check whether any number N contains any prime digit if contains return true else false.', '',
   $t$3. Check whether any number N contains any prime digit if contains return true else false.
Example -> 1. N = 67283034
                       N contains 2, 3, 7 as prime.
                       Output -> True.
                   2. N = 96468
                       N doesn't contains any prime digit
                       Output -> False.$t$),
  ('l1m-pr-21-4', 'Prime Numbers', 'b-l1-math-pr-21', 4, '', '4. Print all the prime number from Range 1 to N. N is in range from 1 to 1e4.', '',
   $t$4. Print all the prime number from Range 1 to N.
    N is in range from 1 to 1e4.$t$),
  -- Prime Numbers · Easy Tweaked (2.2)
  ('l1m-pr-22-1', 'Prime Numbers', 'b-l1-math-pr-22', 1, '', '1. https://codeforces.com/problemset/problem/26/A', 'https://codeforces.com/problemset/problem/26/A', ''),
  ('l1m-pr-22-2', 'Prime Numbers', 'b-l1-math-pr-22', 2, '', '2. https://www.hackerrank.com/challenges/ctci-big-o/problem', 'https://www.hackerrank.com/challenges/ctci-big-o/problem', ''),
  ('l1m-pr-22-3', 'Prime Numbers', 'b-l1-math-pr-22', 3, '', '6. https://leetcode.com/problems/prime-in-diagonal/description/', 'https://leetcode.com/problems/prime-in-diagonal/description/', ''),
  -- Prime Numbers · Medium Standard (3.1)
  ('l1m-pr-31-1', 'Prime Numbers', 'b-l1-math-pr-31', 1, '', '1. Checking for Prime Numbers', 'https://launchpad.ccbp.in/question/6c24bec1-fc07-4c53-8e2c-67d4ba464bc2', ''),
  ('l1m-pr-31-2', 'Prime Numbers', 'b-l1-math-pr-31', 2, '', '2. Noldbach problem', 'https://launchpad.ccbp.in/question/ca5b6fa1-f64f-4f06-9aed-d51f4f651260', ''),
  ('l1m-pr-31-3', 'Prime Numbers', 'b-l1-math-pr-31', 3, '', '3. Next Prime', 'https://launchpad.ccbp.in/question/2e367f60-5852-4c7c-8dd3-18bf27bc9aaf', ''),
  ('l1m-pr-31-4', 'Prime Numbers', 'b-l1-math-pr-31', 4, '', '3. https://leetcode.com/problems/count-primes/description/', 'https://leetcode.com/problems/count-primes/description/', ''),
  ('l1m-pr-31-5', 'Prime Numbers', 'b-l1-math-pr-31', 5, '', '4. https://leetcode.com/problems/prime-palindrome/description/', 'https://leetcode.com/problems/prime-palindrome/description/', ''),
  -- Prime Numbers · Medium Tweaked (3.2)
  ('l1m-pr-32-1', 'Prime Numbers', 'b-l1-math-pr-32', 1, '', '1. https://leetcode.com/problems/maximum-prime-difference/description/', 'https://leetcode.com/problems/maximum-prime-difference/description/', ''),
  ('l1m-pr-32-2', 'Prime Numbers', 'b-l1-math-pr-32', 2, '', '2. https://atcoder.jp/contests/abc239/tasks/abc239_d', 'https://atcoder.jp/contests/abc239/tasks/abc239_d', '')
) AS q(id, subtopic, block, pos, grp, title, url, body)
JOIN core.curriculum_blocks b ON b.id = q.block
ON CONFLICT (id) DO NOTHING;

-- ---------------------------------------------------------------- BONUS (the earlier Maths placeholders)

INSERT INTO core.curriculum_topics (level, name, position, required, created_by)
SELECT 1, 'BONUS', (SELECT COALESCE(max(position), 0) + 1 FROM core.curriculum_topics WHERE level = 1), false, 'soumya ranjan sahoo'
WHERE NOT EXISTS (SELECT 1 FROM core.curriculum_topics WHERE level = 1 AND lower(name) = 'bonus');

INSERT INTO core.curriculum_questions (id, level, topic, subtopic, step, title, source, url, notes, origin, created_by)
SELECT 'bonus-' || q.id, 1, 'BONUS', NULL, q.step, q.title, q.source, q.url, 'Was in Maths › ' || COALESCE(q.subtopic, '-'), 'roadmap', 'soumya ranjan sahoo'
FROM core.curriculum_questions q
WHERE q.level = 1 AND q.topic = 'Maths' AND q.created_by = 'Dummy seed'
ON CONFLICT (id) DO NOTHING;

UPDATE core.curriculum_questions SET archived = true
WHERE level = 1 AND topic = 'Maths' AND created_by = 'Dummy seed' AND NOT archived;

COMMIT;
