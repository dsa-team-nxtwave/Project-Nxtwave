/*

Author : soumya ranjan sahoo
Date : 07 Dec 2026
@ Nxtwave

*/

-- migrate:up
-- A student's position (logs.students level, current_topic, current_subtopic, current_step) follows their Cleared
-- interactions automatically, instead of waiting for an instructor to move it:
--   * Items of a level: its live topics in Question Bank order, each topic's live subtopics in order (a topic
--     without subtopics is one item). BONUS topics are never a position.
--   * An item is cleared when the student has a Cleared interaction at that level listing it (topic, and the
--     subtopic for a topic that has subtopics); names compared loosely, as Analytics does.
--   * Level complete = every REQUIRED item cleared (the conversion rule): the student moves to the next level
--     (recorded in logs.level_changes as "Automatic (cleared interactions)"), repeatedly if that one is too.
--   * Never backwards within a level: a student moves only when the item they are on is already cleared (or isn't
--     an item of their level any more, e.g. BONUS). They then go to the first item after it that isn't cleared;
--     only when everything after it is cleared, to the earliest one still open. On a new level: its first open item.
--     An optional topic (not required, e.g. Introduction, Data Types) is skipped once anything after it is cleared.
--   * The step stays when the item stays; on a new item it starts again (Level 0: the topic name; else 1.1).
--   * Never moves a student down a level.
-- core.sync_student_position(niat_id) applies it; a trigger runs it whenever an interaction is added, changed or
-- deleted (any app or script). It can never make that change fail: errors are swallowed.

CREATE OR REPLACE FUNCTION core.loose_key(t text) RETURNS text LANGUAGE sql IMMUTABLE AS
$$ SELECT regexp_replace(regexp_replace(lower(btrim(t)), '[^a-z0-9&]', '', 'g'), 's$', '') $$;

-- Every item of every level, in order (BONUS left out).
CREATE OR REPLACE VIEW core.roadmap_items AS
SELECT t.level AS lvl, t.name AS topic, st.name AS subtopic, t.required,
       row_number() OVER (PARTITION BY t.level ORDER BY t.position, st.position) AS ord,
       core.loose_key(t.name) AS tk, core.loose_key(st.name) AS sk
FROM core.curriculum_topics t
LEFT JOIN core.curriculum_subtopics st ON st.topic_id = t.id AND NOT st.archived
WHERE NOT t.archived AND core.loose_key(t.name) <> 'bonu';

-- Whether an item is in the cleared lists (a topic without subtopics: any Cleared interaction listing the topic).
CREATE OR REPLACE FUNCTION core.item_cleared(lvl bigint, tk text, sk text, ct text[], cs text[]) RETURNS boolean
LANGUAGE sql IMMUTABLE AS
$$ SELECT CASE WHEN sk IS NULL THEN (lvl || '|' || tk) = ANY(ct) ELSE (lvl || '|' || tk || '|' || sk) = ANY(cs) END $$;

-- Where the student should be now (nothing is written). NULL fields: the student isn't in logs.students.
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
    -- every required item of this level cleared, and there is a next level: move up
    EXIT WHEN NOT EXISTS (SELECT 1 FROM core.roadmap_items r WHERE r.lvl = v_lvl AND r.required)
           OR EXISTS (SELECT 1 FROM core.roadmap_items r WHERE r.lvl = v_lvl AND r.required
                      AND NOT core.item_cleared(r.lvl, r.tk, r.sk, ct, cs))
           OR NOT EXISTS (SELECT 1 FROM core.roadmap_items r WHERE r.lvl = v_lvl + 1);
    v_lvl := v_lvl + 1;
  END LOOP;

  -- the item they are on now (NULL: not an item of the level, e.g. BONUS or a renamed topic)
  SELECT r.ord INTO cur_ord FROM core.roadmap_items r
  WHERE r.lvl = cur.level AND r.tk = core.loose_key(cur.current_topic)
    AND (r.sk IS NOT DISTINCT FROM core.loose_key(cur.current_subtopic) OR (r.sk IS NULL AND cur.current_subtopic IS NULL))
  LIMIT 1;

  -- same level and the current item is still open: stay exactly where they are (never backwards). An optional
  -- item (e.g. Introduction) is no longer open once anything after it is cleared.
  IF v_lvl = cur.level AND cur_ord IS NOT NULL
     AND EXISTS (SELECT 1 FROM core.roadmap_items r WHERE r.lvl = v_lvl AND r.ord = cur_ord
                 AND NOT core.item_cleared(r.lvl, r.tk, r.sk, ct, cs)
                 AND (r.required OR NOT EXISTS (SELECT 1 FROM core.roadmap_items l WHERE l.lvl = r.lvl AND l.ord > r.ord
                                                AND core.item_cleared(l.lvl, l.tk, l.sk, ct, cs)))) THEN
    level := cur.level; topic := cur.current_topic; subtopic := cur.current_subtopic; step := cur.current_step;
    RETURN;
  END IF;

  -- the next open item: after the current one first (same level), else the earliest open one
  -- (an optional item counts as open only while nothing after it in the level is cleared)
  SELECT r.topic, r.subtopic INTO nxt
  FROM core.roadmap_items r
  WHERE r.lvl = v_lvl
    AND NOT core.item_cleared(r.lvl, r.tk, r.sk, ct, cs)
    AND (r.required OR NOT EXISTS (
          SELECT 1 FROM core.roadmap_items l
          WHERE l.lvl = r.lvl AND l.ord > r.ord AND core.item_cleared(l.lvl, l.tk, l.sk, ct, cs)))
  ORDER BY (v_lvl = cur.level AND cur_ord IS NOT NULL AND r.ord < cur_ord), r.ord LIMIT 1;

  IF NOT FOUND THEN
    -- nothing left at the last level: stay where they are
    level := cur.level; topic := cur.current_topic; subtopic := cur.current_subtopic; step := cur.current_step;
    RETURN;
  END IF;

  level := v_lvl; topic := nxt.topic; subtopic := nxt.subtopic;
  IF v_lvl = cur.level AND core.loose_key(nxt.topic) = core.loose_key(cur.current_topic)
     AND core.loose_key(nxt.subtopic) IS NOT DISTINCT FROM core.loose_key(cur.current_subtopic) THEN
    -- same item: keep it exactly as stored, step included
    topic := cur.current_topic; subtopic := cur.current_subtopic; step := cur.current_step;
  ELSIF v_lvl = 0 THEN
    step := nxt.topic;
  ELSE
    step := '1.1 Concept & Prerequisites';
  END IF;
END $$;

-- Moves the student to their target; returns true when something changed.
CREATE OR REPLACE FUNCTION core.sync_student_position(p_niat text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = core, logs, pg_temp AS $$
DECLARE
  t record;
  n int;
  who text := current_setting('app.user_id', true);
BEGIN
  SELECT * INTO t FROM core.student_position_target(p_niat);
  IF t.level IS NULL THEN RETURN false; END IF;
  -- a level change made here is recorded as automatic; whoever was set before is put back after
  PERFORM set_config('app.user_id', 'Automatic (cleared interactions)', true);
  UPDATE logs.students s
  SET level = t.level, current_topic = t.topic, current_subtopic = t.subtopic, current_step = t.step, updated_at = now()
  WHERE upper(s.id) = upper(p_niat)
    AND (s.level, s.current_topic, s.current_subtopic, s.current_step) IS DISTINCT FROM (t.level, t.topic, t.subtopic, t.step);
  GET DIAGNOSTICS n = ROW_COUNT;
  PERFORM set_config('app.user_id', COALESCE(who, ''), true);
  RETURN n > 0;
END $$;

CREATE OR REPLACE FUNCTION core.interactions_sync_position() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = core, logs, pg_temp AS $$
BEGIN
  BEGIN
    IF TG_OP <> 'INSERT' THEN PERFORM core.sync_student_position(OLD.student_id); END IF;
    IF TG_OP <> 'DELETE' AND (TG_OP = 'INSERT' OR upper(NEW.student_id) <> upper(OLD.student_id)) THEN
      PERFORM core.sync_student_position(NEW.student_id);
    END IF;
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'student position sync skipped: %', SQLERRM; -- never block the interaction itself
  END;
  RETURN NULL;
END $$;

DROP TRIGGER IF EXISTS interactions_sync_position ON logs.interactions;
CREATE TRIGGER interactions_sync_position
  AFTER INSERT OR UPDATE OF student_id, level, topics, subtopics, status_post_interaction OR DELETE ON logs.interactions
  FOR EACH ROW EXECUTE FUNCTION core.interactions_sync_position();

-- One-time catch-up: every student's position as the rule says now (never backwards; only the stored position
-- changes, no interaction is touched).
SELECT count(*) FILTER (WHERE core.sync_student_position(s.id)) AS students_moved FROM logs.students s;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'web_svc') THEN
    GRANT SELECT ON core.roadmap_items TO web_svc;
    GRANT EXECUTE ON FUNCTION core.student_position_target(text), core.sync_student_position(text), core.loose_key(text) TO web_svc;
  END IF;
END $$;

-- migrate:down
DROP TRIGGER IF EXISTS interactions_sync_position ON logs.interactions;
DROP FUNCTION IF EXISTS core.interactions_sync_position();
DROP FUNCTION IF EXISTS core.sync_student_position(text);
DROP FUNCTION IF EXISTS core.student_position_target(text);
DROP FUNCTION IF EXISTS core.item_cleared(bigint, text, text, text[], text[]);
DROP VIEW IF EXISTS core.roadmap_items;
DROP FUNCTION IF EXISTS core.loose_key(text);
