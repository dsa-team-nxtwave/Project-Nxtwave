/*

Author : soumya ranjan sahoo
Date : 10 Dec 2026
@ Nxtwave

*/

-- migrate:up
-- Level 0 becomes ONE topic, "Programming Basics", whose subtopics are the old Level 0 topics in the same order:
-- Introduction, Data Types, If else, Loops, Traversal, Time & Space Complexity analysis, Pattern Questions. So an
-- instructor can take several of them in one sitting (one transcript, one set of remarks; an outcome and a rating
-- per subtopic, each subtopic saved as its own interaction). Changed everywhere the old names are stored:
--   * core.curriculum_topics / _subtopics: the new topic and its 7 subtopics; the old 7 topic rows are removed.
--     Introduction and Data Types stay optional for completing the level (new column curriculum_subtopics.required).
--   * core.curriculum_blocks (the sheet's rules) and core.curriculum_questions: moved under Programming Basics, each
--     under its subtopic; nothing else about them changes (ids, text, order, archived).
--   * logs.interactions (Level 0): topics = "Programming Basics", subtopics = what was covered, with the hand-typed
--     names of older logs read as the subtopic they mean ("If-Else", "Traversals", "datatypes." …). A name that
--     matches none of them is kept as it was typed. One saved interaction stays one interaction.
--   * logs.students at Level 0: current topic "Programming Basics", current subtopic and step = the old topic.
--   * core.interaction_request_topics and core.doubt_tickets (Level 0): the same topic → subtopic move.
--   * Level 0's BONUS topic (12 placeholder questions) is archived with its questions: gone from every picker,
--     still there for the 2 interaction requests that named it.
-- The student-position rule (20261211000001) now reads the optional flag per subtopic and, at Level 0, sets the
-- step to the subtopic. The rule's trigger is paused while the old interactions are renamed (run once per row, it
-- takes minutes on live and passes the 2-minute statement limit): students keep their mapped position, and the
-- rule moves each of them at their next interaction, as always.
-- Safe on a database without the old Level 0 topics (CI, a fresh copy): the move is skipped.

SELECT set_config('statement_timeout', '5min', true),  -- this transaction only
       set_config('app.source', 'migration', true),
       set_config('app.source_detail', 'Level 0 → Programming Basics', true),
       set_config('app.actor_name', 'soumya ranjan sahoo', true),
       set_config('app.actor_role', 'admin', true);

-- ---------------------------------------------------------------- optional subtopics

ALTER TABLE core.curriculum_subtopics ADD COLUMN IF NOT EXISTS required boolean NOT NULL DEFAULT true;

-- An item counts towards completing its level when its topic does and (for a subtopic) the subtopic does.
CREATE OR REPLACE VIEW core.roadmap_items AS
SELECT t.level AS lvl, t.name AS topic, st.name AS subtopic, t.required AND COALESCE(st.required, true) AS required,
       row_number() OVER (PARTITION BY t.level ORDER BY t.position, st.position) AS ord,
       core.loose_key(t.name) AS tk, core.loose_key(st.name) AS sk
FROM core.curriculum_topics t
LEFT JOIN core.curriculum_subtopics st ON st.topic_id = t.id AND NOT st.archived
WHERE NOT t.archived AND core.loose_key(t.name) <> 'bonu';

-- ---------------------------------------------------------------- the move

-- The old Level 0 topics, in order, with how a hand-typed name is recognised (lower case, regular expression).
CREATE TEMP TABLE l0_items (pos int PRIMARY KEY, name text NOT NULL, rx text NOT NULL, sub_id text NOT NULL) ON COMMIT DROP;
INSERT INTO l0_items VALUES
  (1, 'Introduction',                     'intro',                          's-l0-intro'),
  (2, 'Data Types',                       'data ?-?types?',                 's-l0-datatypes'),
  (3, 'If else',                          'if ?-? ?else',                   's-l0-ifelse'),
  (4, 'Loops',                            'loop',                           's-l0-loops'),
  (5, 'Traversal',                        't[ra][a-z]*v[a-z]*s[a-z]*l',     's-l0-traversal'),
  (6, 'Time & Space Complexity analysis', 'complex|time|tc and sc',         's-l0-complexity'),
  (7, 'Pattern Questions',                'pattern',                        's-l0-patterns');

-- What a comma-separated list of hand-typed Level 0 names covered: the subtopics recognised (roadmap order), then
-- anything recognised as none of them, as typed. Empty pieces are dropped.
CREATE FUNCTION pg_temp.l0_subtopics(list text) RETURNS text LANGUAGE sql STABLE AS $$
  WITH piece AS (
    SELECT btrim(p) AS p, ord FROM unnest(string_to_array(COALESCE(list, ''), ',')) WITH ORDINALITY AS u(p, ord) WHERE btrim(p) <> ''
  ), known AS (
    SELECT DISTINCT i.pos, i.name FROM piece JOIN l0_items i ON lower(piece.p) ~ i.rx
  ), unknown AS (
    SELECT p, min(ord) AS ord FROM piece WHERE NOT EXISTS (SELECT 1 FROM l0_items i WHERE lower(piece.p) ~ i.rx) GROUP BY p
  )
  SELECT COALESCE(string_agg(name, ', ' ORDER BY k, o), '')
  FROM (SELECT name, 0 AS k, pos AS o FROM known UNION ALL SELECT p, 1, ord FROM unknown) x
$$;

DO $$
DECLARE
  pb constant text := 'Programming Basics';
  pb_id constant text := 't-l0-progbasics';
  old_ids text[];
BEGIN
  SELECT array_agg(t.id) INTO old_ids
  FROM core.curriculum_topics t JOIN l0_items i ON i.name = t.name WHERE t.level = 0;
  IF COALESCE(array_length(old_ids, 1), 0) = 0 OR EXISTS (SELECT 1 FROM core.curriculum_topics WHERE level = 0 AND lower(name) = lower(pb)) THEN
    RAISE NOTICE 'Level 0 move skipped: no old Level 0 topics here, or Programming Basics already exists.';
    RETURN;
  END IF;

  -- The new topic first in Level 0, and its subtopics (each keeps its old topic's optional flag and archived state).
  INSERT INTO core.curriculum_topics (id, level, name, position, max_step, required, archived, created_by)
  VALUES (pb_id, 0, pb, 1, NULL, true, false, 'soumya ranjan sahoo');
  INSERT INTO core.curriculum_subtopics (id, topic_id, name, position, archived, required, created_by)
  SELECT i.sub_id, pb_id, i.name, i.pos, t.archived, t.required, 'soumya ranjan sahoo'
  FROM l0_items i JOIN core.curriculum_topics t ON t.level = 0 AND t.name = i.name;

  -- The sheet's rule blocks and the questions.
  UPDATE core.curriculum_blocks SET topic_id = pb_id WHERE topic_id = ANY (old_ids);
  UPDATE core.curriculum_questions q SET topic = pb, subtopic = i.name
  FROM l0_items i WHERE q.level = 0 AND q.topic = i.name;

  -- Interaction requests and doubt tickets.
  UPDATE core.interaction_request_topics r SET topic = pb, subtopic = i.name, subtopic_id = i.sub_id
  FROM l0_items i WHERE r.level = 0 AND r.topic = i.name;
  UPDATE core.doubt_tickets d SET topic = pb, subtopic = i.name
  FROM l0_items i WHERE d.level = 0 AND d.topic = i.name;

  -- Students at Level 0: topic and subtopic in the same update (a topic change alone clears the subtopic). Also
  -- students added after the new default (Programming Basics) reached the database but before this ran: they have
  -- no subtopic yet and start on Introduction.
  -- The subtopic is the old topic when it is one of the 7 (as typed or close to it), else Introduction.
  UPDATE logs.students s
  SET current_topic = pb,
      current_subtopic = n.name,
      current_step = n.name,
      updated_at = now()
  FROM logs.students s2
  CROSS JOIN LATERAL (
    SELECT COALESCE((SELECT i.name FROM l0_items i WHERE lower(s2.current_topic) ~ i.rx ORDER BY i.pos LIMIT 1), 'Introduction') AS name
  ) n
  WHERE s2.id = s.id AND s.level = 0 AND (s.current_topic IS DISTINCT FROM pb OR s.current_subtopic IS NULL);

  -- Level 0 interactions (logged before subtopics existed there, so `subtopics` is empty on all of them). A rename
  -- only: the position trigger is paused for it (see the top), and back on before this transaction ends.
  ALTER TABLE logs.interactions DISABLE TRIGGER interactions_sync_position;
  UPDATE logs.interactions it
  SET topics = pb, subtopics = pg_temp.l0_subtopics(it.topics)
  WHERE COALESCE(it.level, 0) = 0 AND it.topics IS DISTINCT FROM pb AND COALESCE(it.subtopics, '') = ''
    AND btrim(replace(COALESCE(it.topics, ''), ',', '')) <> '';  -- a log with no topic stays as it is
  ALTER TABLE logs.interactions ENABLE TRIGGER interactions_sync_position;

  -- The old topics are now empty: removed (their rows would only show as archived duplicates).
  DELETE FROM core.curriculum_topics WHERE id = ANY (old_ids);

  -- Level 0's BONUS (placeholder questions): archived with its questions.
  UPDATE core.curriculum_questions SET archived = true WHERE level = 0 AND topic = 'BONUS' AND NOT archived;
  UPDATE core.curriculum_topics SET archived = true WHERE level = 0 AND name = 'BONUS' AND NOT archived;
END $$;

-- New students start at Level 0 / Programming Basics; the position rule puts them on Introduction at their
-- first interaction (the interactions service's schema.sql sets the same default).
ALTER TABLE logs.students ALTER COLUMN current_topic SET DEFAULT 'Programming Basics';

-- ---------------------------------------------------------------- the position rule (20261211000001), two changes:
-- optional is read per item (view above), and at Level 0 the step is the subtopic.

CREATE OR REPLACE FUNCTION core.student_position_target(p_niat text,
  OUT level smallint, OUT topic text, OUT subtopic text, OUT step text)
LANGUAGE plpgsql STABLE SET search_path = core, logs, pg_temp AS $$
DECLARE
  cur record;
  v_lvl smallint;
  nxt record;
  cur_ord bigint;
  guard int := 0;
  ct text[];  -- cleared topics, "level|topic"
  cs text[];  -- cleared subtopics, "level|topic|subtopic"
BEGIN
  SELECT s.level, s.current_topic, s.current_subtopic, s.current_step INTO cur
  FROM logs.students s WHERE upper(s.id) = upper(p_niat);
  IF NOT FOUND THEN RETURN; END IF;

  SELECT COALESCE(array_agg(DISTINCT COALESCE(it.level, 0) || '|' || core.loose_key(t)), '{}'),
         COALESCE(array_agg(DISTINCT COALESCE(it.level, 0) || '|' || core.loose_key(t) || '|' || core.loose_key(s)) FILTER (WHERE s IS NOT NULL), '{}')
  INTO ct, cs
  FROM logs.interactions it
  CROSS JOIN LATERAL unnest(string_to_array(it.topics, ',')) AS t
  LEFT JOIN LATERAL unnest(string_to_array(NULLIF(it.subtopics, ''), ',')) AS s ON true
  WHERE upper(it.student_id) = upper(p_niat) AND it.status_post_interaction = 'Cleared';

  v_lvl := COALESCE(cur.level, 0);
  LOOP
    guard := guard + 1;
    EXIT WHEN guard > 16;
    EXIT WHEN NOT EXISTS (SELECT 1 FROM core.roadmap_items r WHERE r.lvl = v_lvl AND r.required)
           OR EXISTS (SELECT 1 FROM core.roadmap_items r WHERE r.lvl = v_lvl AND r.required
                      AND NOT core.item_cleared(r.lvl, r.tk, r.sk, ct, cs))
           OR NOT EXISTS (SELECT 1 FROM core.roadmap_items r WHERE r.lvl = v_lvl + 1);
    v_lvl := v_lvl + 1;
  END LOOP;

  SELECT r.ord INTO cur_ord FROM core.roadmap_items r
  WHERE r.lvl = cur.level AND r.tk = core.loose_key(cur.current_topic)
    AND (r.sk IS NOT DISTINCT FROM core.loose_key(cur.current_subtopic) OR (r.sk IS NULL AND cur.current_subtopic IS NULL))
  LIMIT 1;

  IF v_lvl = cur.level AND cur_ord IS NOT NULL
     AND EXISTS (SELECT 1 FROM core.roadmap_items r WHERE r.lvl = v_lvl AND r.ord = cur_ord
                 AND NOT core.item_cleared(r.lvl, r.tk, r.sk, ct, cs)
                 AND (r.required OR NOT EXISTS (SELECT 1 FROM core.roadmap_items l WHERE l.lvl = r.lvl AND l.ord > r.ord
                                                AND core.item_cleared(l.lvl, l.tk, l.sk, ct, cs)))) THEN
    level := cur.level; topic := cur.current_topic; subtopic := cur.current_subtopic; step := cur.current_step;
    RETURN;
  END IF;

  SELECT r.topic, r.subtopic INTO nxt
  FROM core.roadmap_items r
  WHERE r.lvl = v_lvl
    AND NOT core.item_cleared(r.lvl, r.tk, r.sk, ct, cs)
    AND (r.required OR NOT EXISTS (
          SELECT 1 FROM core.roadmap_items l
          WHERE l.lvl = r.lvl AND l.ord > r.ord AND core.item_cleared(l.lvl, l.tk, l.sk, ct, cs)))
  ORDER BY (v_lvl = cur.level AND cur_ord IS NOT NULL AND r.ord < cur_ord), r.ord LIMIT 1;

  IF NOT FOUND THEN
    level := cur.level; topic := cur.current_topic; subtopic := cur.current_subtopic; step := cur.current_step;
    RETURN;
  END IF;

  level := v_lvl; topic := nxt.topic; subtopic := nxt.subtopic;
  IF v_lvl = cur.level AND core.loose_key(nxt.topic) = core.loose_key(cur.current_topic)
     AND core.loose_key(nxt.subtopic) IS NOT DISTINCT FROM core.loose_key(cur.current_subtopic) THEN
    topic := cur.current_topic; subtopic := cur.current_subtopic; step := cur.current_step;
  ELSIF v_lvl = 0 THEN
    step := COALESCE(nxt.subtopic, nxt.topic);  -- Level 0 has no steps: the step is the item itself
  ELSE
    step := '1.1 Concept & Prerequisites';
  END IF;
END $$;

-- migrate:down
-- Puts back the view and the position rule of 20261211000001 and the old default. The Level 0 move itself is not
-- undone (restore from a backup for that).
ALTER TABLE logs.students ALTER COLUMN current_topic SET DEFAULT 'Introduction';
CREATE OR REPLACE VIEW core.roadmap_items AS
SELECT t.level AS lvl, t.name AS topic, st.name AS subtopic, t.required,
       row_number() OVER (PARTITION BY t.level ORDER BY t.position, st.position) AS ord,
       core.loose_key(t.name) AS tk, core.loose_key(st.name) AS sk
FROM core.curriculum_topics t
LEFT JOIN core.curriculum_subtopics st ON st.topic_id = t.id AND NOT st.archived
WHERE NOT t.archived AND core.loose_key(t.name) <> 'bonu';
ALTER TABLE core.curriculum_subtopics DROP COLUMN IF EXISTS required;
