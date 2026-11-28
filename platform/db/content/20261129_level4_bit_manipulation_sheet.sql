-- Level 4 › Bit Manipulation interaction sheet → Question Bank.
--
-- One block per row of the sheet (1.1, 1.2, 2.1, 2.2, 3.1, 3.2 — the sheet already uses the app's steps), its
-- columns as written; questions word for word. As for the earlier sheets: the "Step 0" row is the note at the
-- top of the 1.1 rules, links are stored as https://. 2.1's first question has a link but no name in the
-- sheet (it is the "q1" that is mandatory): its link is its title.
--
-- Also: the "Dummy seed" placeholders of Level 4 › Bit Manipulation move to a Level 4 BONUS topic (copied,
-- originals archived, so they can be restored).
--
-- Needs migration 20261127000001_curriculum_blocks. Safe to run again: fixed ids, ON CONFLICT DO NOTHING.
-- The change log records it as an Excel import ("Bit Manipulation interaction sheet") by soumya ranjan sahoo.
--   psql "$WEB_DATABASE_URL" -v ON_ERROR_STOP=1 -f platform/db/content/20261129_level4_bit_manipulation_sheet.sql

BEGIN;

SELECT set_config('app.source', 'excel', true),
       set_config('app.source_detail', 'Bit Manipulation interaction sheet', true),
       set_config('app.actor_staff_id', COALESCE((SELECT id::text FROM core.staff WHERE lower(name) = 'soumya ranjan sahoo' LIMIT 1), ''), true),
       set_config('app.actor_name', 'soumya ranjan sahoo', true),
       set_config('app.actor_email', COALESCE((SELECT lower(email::text) FROM core.staff WHERE lower(name) = 'soumya ranjan sahoo' LIMIT 1), ''), true),
       set_config('app.actor_role', 'admin', true);

-- ---------------------------------------------------------------- blocks (the sheet's rows)

INSERT INTO core.curriculum_blocks (id, level, topic_id, position, step, rating_step, pool_note, ask, hints, revisit, minutes, expectation, created_by)
SELECT b.id, 4, t.id, b.position, b.step, b.rating_step, b.pool_note, b.ask, b.hints, b.revisit, '', b.expectation, 'soumya ranjan sahoo'
FROM (VALUES
  ('b-l4-bit-11', 1, '1.1', 'Concept & Prerequisites',
   $t$Step 0 · NO theory based knowledge
Here Student is expected to answer all 1.1 questions$t$,
   'Pick 4 questions', '1 to 2 hints can be given', 'Mandatory to complete this step',
   $t$Student should explain in own words (not just recite). Must correctly trace small examples by hand, e.g. 5 & 3, 5 ^ 3, 5 << 2. Must know XOR basics and two's complement idea.$t$),
  ('b-l4-bit-12', 2, '1.2', 'Complexity & Reasoning', '', 'Pick any 2 question', 'NO hints are given', 'Mandatory to complete this step',
   $t$Student should connect bit-length to log N, and know that bitwise ops are O(1) for fixed-width integers.
Student should give numeric answers with reasoning (e.g. 1,000,000 ~ 2^20, so ~20 bits).$t$),
  ('b-l4-bit-21', 3, '2.1', 'easy - standard question', '', 'q1 is mandatory, pick any one from remaining', 'NO hints are given', 'Mandatory to complete this step', ''),
  ('b-l4-bit-22', 4, '2.2', 'easy - tweeked question', '', 'pick any 1', $t$If need, one hint or two hints are given based on student's logic & progress$t$, 'Mandatory to complete this step, depends on student level', ''),
  ('b-l4-bit-31', 5, '3.1', 'medium standard question', '', 'pick any 1', 'NO hints are given', 'Mandatory to complete this step', ''),
  ('b-l4-bit-32', 6, '3.2', 'medium tweeked question', '', 'pick any 1', $t$If need, one hint or two hints are given based on student's logic & progress$t$,
   $t$NOT mandatory to answer this Question, can proceed to next step even if the student didn't answer
after the interaction ask the student to try solving that question before moving to next topic/subtopic$t$, '')
) AS b(id, position, step, rating_step, pool_note, ask, hints, revisit, expectation)
JOIN core.curriculum_topics t ON t.level = 4 AND t.name = 'Bit Manipulation'
ON CONFLICT (id) DO NOTHING;

-- ---------------------------------------------------------------- questions (the sheet's pools)

INSERT INTO core.curriculum_questions (id, level, topic, subtopic, step, title, source, url, notes, origin, created_by, block_id, pool_group, position, body)
SELECT q.id, 4, 'Bit Manipulation', NULL, b.step, q.title, '', q.url, '', 'roadmap', 'soumya ranjan sahoo', q.block, '', q.pos, ''
FROM (VALUES
  -- 1.1
  ('l4bit-11-00', 'b-l4-bit-11', 1, 'Define bit manipulation.', ''),
  ('l4bit-11-01', 'b-l4-bit-11', 2, '1.Convert Decimal to Binary, (pen and paper)', ''),
  ('l4bit-11-02', 'b-l4-bit-11', 3, '2. What do the operators &, |, ^ and ~ do? Give the truth table of each.', ''),
  ('l4bit-11-03', 'b-l4-bit-11', 4, '3. What is the difference between left shift (<<) and right shift (>>)?', ''),
  ('l4bit-11-04', 'b-l4-bit-11', 5, '4. What does x << k do mathematically? What does x >> k do?', ''),
  ('l4bit-11-05', 'b-l4-bit-11', 6, '5. What are the XOR properties? (a^a, a^0, commutative, associative)', ''),
  ('l4bit-11-06', 'b-l4-bit-11', 7, '6. How do you check whether a number is odd or even using bit operations?', ''),
  ('l4bit-11-07', 'b-l4-bit-11', 8, '7. How are negative numbers stored?', ''),
  ('l4bit-11-08', 'b-l4-bit-11', 9, '8. What is the logical right shift ?', ''),
  ('l4bit-11-09', 'b-l4-bit-11', 10, '9. What is the difference between & and && (| and ||) in code?', ''),
  ('l4bit-11-10', 'b-l4-bit-11', 11, '10. What is the value of ~0 and ~5? Why?', ''),
  ('l4bit-11-11', 'b-l4-bit-11', 12, '11///. What is the operator precedence issue with bitwise operators? (e.g. x & 1 == 0)', ''),
  ('l4bit-11-12', 'b-l4-bit-11', 13, '12. How many bits does an int / long use? What is the max value of a signed 32-bit int?', ''),
  ('l4bit-11-13', 'b-l4-bit-11', 14, $t$13. What is the difference between a bit being 'set' and 'unset'?$t$, ''),
  ('l4bit-11-14', 'b-l4-bit-11', 15, '14. What is the result of x & (x-1)? What does it do to the binary form of x?', ''),
  ('l4bit-11-15', 'b-l4-bit-11', 16, '15. What happens if you shift by a number >= number of bits in the type?', ''),
  -- 1.2
  ('l4bit-12-1', 'b-l4-bit-12', 1, '1. What is the time complexity of a single bitwise operation?', ''),
  ('l4bit-12-2', 'b-l4-bit-12', 2, '2. How many bits are needed to represent a number N?', ''),
  ('l4bit-12-3', 'b-l4-bit-12', 3, '3. Why does a loop that does n >>= 1 until n == 0 run O(log N) times?', ''),
  ('l4bit-12-4', 'b-l4-bit-12', 4, $t$4. How many iterations does the loop 'while(n) { n = n & (n-1); count++; }' run, and why?$t$, ''),
  ('l4bit-12-5', 'b-l4-bit-12', 5, '5. How many iterations does counting set bits take by checking every bit of a 32-bit integer?', ''),
  ('l4bit-12-6', 'b-l4-bit-12', 6, '6. For N = 1,000,000, approximately how many bits are needed?', ''),
  ('l4bit-12-7', 'b-l4-bit-12', 7, '7. If a number has k set bits, how many iterations are needed to count all the set bits by repeatedly removing the rightmost set bit?', ''),
  ('l4bit-12-8', 'b-l4-bit-12', 8, '8. How many bits are needed to represent all numbers from 0 to 1023?', ''),
  ('l4bit-12-9', 'b-l4-bit-12', 9, '9. What is the space complexity of swapping two numbers using XOR, versus using a temp variable?', ''),
  -- 2.1
  ('l4bit-21-1', 'b-l4-bit-21', 1, 'https://launchpad.ccbp.in/course?c_id=4c6731e8-536f-4925-8e12-71b5d9d345e1&q_id=1e13d32b-ae92-4411-b560-d1e50f5a226d&s_id=b8ffb4bf-8635-43c9-aabc-a688a816c942&t_id=09414730-f55a-4eac-9d0d-0e9fb52992d4', 'https://launchpad.ccbp.in/course?c_id=4c6731e8-536f-4925-8e12-71b5d9d345e1&q_id=1e13d32b-ae92-4411-b560-d1e50f5a226d&s_id=b8ffb4bf-8635-43c9-aabc-a688a816c942&t_id=09414730-f55a-4eac-9d0d-0e9fb52992d4'),
  ('l4bit-21-2', 'b-l4-bit-21', 2, 'Minimum Bit flip to Convert an Array', 'https://launchpad.ccbp.in/course?c_id=4c6731e8-536f-4925-8e12-71b5d9d345e1&q_id=b5810b00-fe63-4576-b5b7-4b3e42574ea5&s_id=713a3802-2ec4-40b6-8149-7c8260eea8cc&t_id=09414730-f55a-4eac-9d0d-0e9fb52992d4'),
  ('l4bit-21-3', 'b-l4-bit-21', 3, 'Check If a Number is Poer of 2', 'https://launchpad.ccbp.in/course?c_id=4c6731e8-536f-4925-8e12-71b5d9d345e1&q_id=49eb796c-e779-48e7-b02b-06e71e85b40d&s_id=178d4baf-5b31-41a9-b965-5cff326f77ee&t_id=09414730-f55a-4eac-9d0d-0e9fb52992d4'),
  ('l4bit-21-4', 'b-l4-bit-21', 4, 'Remove the Rightmost set Bit', 'https://launchpad.ccbp.in/course?c_id=4c6731e8-536f-4925-8e12-71b5d9d345e1&q_id=e3449e97-e402-4d9e-bf32-5f95b264ec47&s_id=50c8754c-1e86-4f30-8bc2-1c6425b7245c&t_id=09414730-f55a-4eac-9d0d-0e9fb52992d4'),
  ('l4bit-21-5', 'b-l4-bit-21', 5, 'Missing Number', 'https://launchpad.ccbp.in/course?c_id=4c6731e8-536f-4925-8e12-71b5d9d345e1&q_id=0b4e8a8a-c5a3-4e18-bb24-2d26388e26d3&s_id=bd97754e-95ce-40a6-a8d7-44eb20471a55&t_id=09414730-f55a-4eac-9d0d-0e9fb52992d4'),
  ('l4bit-21-6', 'b-l4-bit-21', 6, 'Add Two Binary Strings', 'https://launchpad.ccbp.in/course?c_id=4c6731e8-536f-4925-8e12-71b5d9d345e1&q_id=36fd6dfa-530a-41a2-87ff-082423d99f84&s_id=bd97754e-95ce-40a6-a8d7-44eb20471a55&t_id=09414730-f55a-4eac-9d0d-0e9fb52992d4'),
  ('l4bit-21-7', 'b-l4-bit-21', 7, 'XOR Parity Triplet ||', 'https://launchpad.ccbp.in/course?c_id=4c6731e8-536f-4925-8e12-71b5d9d345e1&q_id=ad0219b7-29b2-4c67-a877-2605ae27fe57&s_id=bd97754e-95ce-40a6-a8d7-44eb20471a55&t_id=09414730-f55a-4eac-9d0d-0e9fb52992d4'),
  ('l4bit-21-8', 'b-l4-bit-21', 8, 'Maximum ZERO-AND Start', 'https://launchpad.ccbp.in/course?c_id=4c6731e8-536f-4925-8e12-71b5d9d345e1&q_id=7aa75866-463a-4814-92e8-602f05acdc2e&s_id=bd97754e-95ce-40a6-a8d7-44eb20471a55&t_id=09414730-f55a-4eac-9d0d-0e9fb52992d4'),
  ('l4bit-21-9', 'b-l4-bit-21', 9, '2. Swap two numbers', 'https://launchpad.ccbp.in/course?c_id=4c6731e8-536f-4925-8e12-71b5d9d345e1&q_id=6e44b5aa-de95-4a72-b356-d9453a45f9d9&s_id=1575c5dc-12de-4cdc-9602-ffc4b2a2cbaf&t_id=09414730-f55a-4eac-9d0d-0e9fb52992d4'),
  -- 2.2
  ('l4bit-22-1', 'b-l4-bit-22', 1, 'Odd Occurence of Two Numbers', 'https://launchpad.ccbp.in/course?c_id=4c6731e8-536f-4925-8e12-71b5d9d345e1&q_id=ebdeb971-304e-447d-90c9-0e9e655cf58b&s_id=bd97754e-95ce-40a6-a8d7-44eb20471a55&t_id=09414730-f55a-4eac-9d0d-0e9fb52992d4'),
  ('l4bit-22-2', 'b-l4-bit-22', 2, 'Divide Two Numbers', 'https://launchpad.ccbp.in/course?c_id=4c6731e8-536f-4925-8e12-71b5d9d345e1&q_id=838cec9e-217f-4dd3-a0d3-4d94c941d183&s_id=cb8c5a7a-99c0-42a8-b9cd-ebf3ae6efa08&t_id=09414730-f55a-4eac-9d0d-0e9fb52992d4'),
  ('l4bit-22-3', 'b-l4-bit-22', 3, 'Triplet Anamoly Detection', 'https://launchpad.ccbp.in/course?c_id=4c6731e8-536f-4925-8e12-71b5d9d345e1&q_id=706f4ceb-49e8-49a3-bca3-0f24be658a8f&s_id=cb8c5a7a-99c0-42a8-b9cd-ebf3ae6efa08&t_id=09414730-f55a-4eac-9d0d-0e9fb52992d4'),
  ('l4bit-22-4', 'b-l4-bit-22', 4, 'Single Number |||', 'https://launchpad.ccbp.in/course?c_id=4c6731e8-536f-4925-8e12-71b5d9d345e1&q_id=49cc6281-5d50-446e-a67d-ddf7afb9854b&s_id=bd97754e-95ce-40a6-a8d7-44eb20471a55&t_id=09414730-f55a-4eac-9d0d-0e9fb52992d4'),
  -- 3.1
  ('l4bit-31-1', 'b-l4-bit-31', 1, '1. Single Number', 'https://launchpad.ccbp.in/course?c_id=4c6731e8-536f-4925-8e12-71b5d9d345e1&q_id=22e79dd2-7872-4b80-9fcf-a5b4bb006a80&s_id=1575c5dc-12de-4cdc-9602-ffc4b2a2cbaf&t_id=09414730-f55a-4eac-9d0d-0e9fb52992d4'),
  ('l4bit-31-2', 'b-l4-bit-31', 2, '2. Missing Number', 'https://launchpad.ccbp.in/course?c_id=4c6731e8-536f-4925-8e12-71b5d9d345e1&q_id=0b4e8a8a-c5a3-4e18-bb24-2d26388e26d3&s_id=bd97754e-95ce-40a6-a8d7-44eb20471a55&t_id=09414730-f55a-4eac-9d0d-0e9fb52992d4'),
  ('l4bit-31-3', 'b-l4-bit-31', 3, '3. Bitwise XOR for a Given Range', 'https://launchpad.ccbp.in/course?c_id=4c6731e8-536f-4925-8e12-71b5d9d345e1&q_id=fb62bc0f-e469-4790-b990-30adb7226e28&s_id=1575c5dc-12de-4cdc-9602-ffc4b2a2cbaf&t_id=09414730-f55a-4eac-9d0d-0e9fb52992d4'),
  ('l4bit-31-4', 'b-l4-bit-31', 4, '4. Add Two Numbers Without Using +/-', 'https://launchpad.ccbp.in/course?c_id=4c6731e8-536f-4925-8e12-71b5d9d345e1&q_id=c0e53ed6-c437-4e3f-852e-096c7042ef09&s_id=1575c5dc-12de-4cdc-9602-ffc4b2a2cbaf&t_id=09414730-f55a-4eac-9d0d-0e9fb52992d4'),
  ('l4bit-31-5', 'b-l4-bit-31', 5, '5. Power of Four', 'https://leetcode.com/problems/power-of-four/'),
  ('l4bit-31-6', 'b-l4-bit-31', 6, '6. Binary Bits Reversal', 'https://launchpad.ccbp.in/course?c_id=4c6731e8-536f-4925-8e12-71b5d9d345e1&q_id=cc08984e-688f-4d27-abfb-89361a51d421&s_id=cb8c5a7a-99c0-42a8-b9cd-ebf3ae6efa08&t_id=09414730-f55a-4eac-9d0d-0e9fb52992d4'),
  -- 3.2
  ('l4bit-32-1', 'b-l4-bit-32', 1, '1. Single Number III', 'https://launchpad.ccbp.in/course?c_id=4c6731e8-536f-4925-8e12-71b5d9d345e1&q_id=49cc6281-5d50-446e-a67d-ddf7afb9854b&s_id=bd97754e-95ce-40a6-a8d7-44eb20471a55&t_id=09414730-f55a-4eac-9d0d-0e9fb52992d4'),
  ('l4bit-32-2', 'b-l4-bit-32', 2, '2. Maximum Zero-AND Start', 'https://launchpad.ccbp.in/course?c_id=4c6731e8-536f-4925-8e12-71b5d9d345e1&q_id=7aa75866-463a-4814-92e8-602f05acdc2e&s_id=bd97754e-95ce-40a6-a8d7-44eb20471a55&t_id=09414730-f55a-4eac-9d0d-0e9fb52992d4'),
  ('l4bit-32-3', 'b-l4-bit-32', 3, '3. XOR Parity Triplets II', 'https://launchpad.ccbp.in/course?c_id=4c6731e8-536f-4925-8e12-71b5d9d345e1&q_id=ad0219b7-29b2-4c67-a877-2605ae27fe57&s_id=bd97754e-95ce-40a6-a8d7-44eb20471a55&t_id=09414730-f55a-4eac-9d0d-0e9fb52992d4'),
  ('l4bit-32-4', 'b-l4-bit-32', 4, '4. 201. Bitwise AND of Numbers Range', 'https://leetcode.com/problems/bitwise-and-of-numbers-range/'),
  ('l4bit-32-5', 'b-l4-bit-32', 5, '5. 1318. Minimum Flips to Make a OR b Equal to c', 'https://leetcode.com/problems/minimum-flips-to-make-a-or-b-equal-to-c/')
) AS q(id, block, pos, title, url)
JOIN core.curriculum_blocks b ON b.id = q.block
ON CONFLICT (id) DO NOTHING;

-- ---------------------------------------------------------------- BONUS (earlier placeholders and old imports)

INSERT INTO core.curriculum_topics (level, name, position, required, created_by)
SELECT 4, 'BONUS', (SELECT COALESCE(max(position), 0) + 1 FROM core.curriculum_topics WHERE level = 4), false, 'soumya ranjan sahoo'
WHERE NOT EXISTS (SELECT 1 FROM core.curriculum_topics WHERE level = 4 AND lower(name) = 'bonus');

INSERT INTO core.curriculum_questions (id, level, topic, subtopic, step, title, source, url, notes, origin, created_by)
SELECT 'bonus-' || q.id, 4, 'BONUS', NULL, q.step, q.title, q.source, q.url, 'Was in ' || q.topic || COALESCE(' › ' || q.subtopic, ''), 'roadmap', 'soumya ranjan sahoo'
FROM core.curriculum_questions q
WHERE q.level = 4 AND q.topic = 'Bit Manipulation' AND q.created_by IN ('Dummy seed', 'Imported from the Interactions app')
ON CONFLICT (id) DO NOTHING;

UPDATE core.curriculum_questions SET archived = true
WHERE level = 4 AND topic = 'Bit Manipulation' AND created_by IN ('Dummy seed', 'Imported from the Interactions app') AND NOT archived;

COMMIT;
