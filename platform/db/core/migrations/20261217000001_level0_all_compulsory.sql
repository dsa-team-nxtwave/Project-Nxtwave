/*

Author : soumya ranjan sahoo
Date : 11 Dec 2026
@ Nxtwave

*/

-- migrate:up
-- Level 0: Introduction and Data Types are compulsory too, so all 7 Programming Basics subtopics must be cleared
-- to complete the level. Nobody is moved now; the position rule applies it at each student's next interaction.
UPDATE core.curriculum_subtopics SET required = true
WHERE topic_id = 't-l0-progbasics' AND name IN ('Introduction', 'Data Types') AND NOT required;

-- migrate:down
UPDATE core.curriculum_subtopics SET required = false
WHERE topic_id = 't-l0-progbasics' AND name IN ('Introduction', 'Data Types');
