import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { expire, TAGS } from "@/common/data/cache";
import type { SessionUser } from "@/common/auth/roles";
import { withChange } from "@/common/db/change";
import { authMode } from "@/common/auth/config";
import { getDb } from "@/common/db/pool";
import { canEditCurriculum } from "./structure";

/**
 * Curriculum blocks (core.curriculum_blocks): the rows of a level's interaction sheet, each with
 * its rules (step, step-wise rating, how many to ask, hints, revisit, time, expectation) and its
 * pool of questions (questions point at their block). A block with no topic applies to the whole
 * level. Until the migration (20261127000001_curriculum_blocks) has run on a database, there are no
 * blocks and the Curriculum page shows questions as before.
 */
export type Block = {
  id: string;
  level: number;
  /** Topic name; null = the whole level. */
  topic: string | null;
  position: number;
  step: string;
  ratingStep: string;
  poolNote: string;
  ask: string;
  hints: string;
  revisit: string;
  minutes: string;
  expectation: string;
};

const known = globalThis as unknown as { __curriculumBlocks?: { ok: boolean; at: number } };

/**
 * Whether this database has the blocks table and the new question columns. Remembered once true;
 * while false it's checked again at most once a minute (so running the migration needs no restart).
 */
export async function hasBlocks(): Promise<boolean> {
  if (authMode() !== "database") return false;
  const k = known.__curriculumBlocks;
  if (k && (k.ok || Date.now() - k.at < 60_000)) return k.ok;
  const { rows } = await getDb().query<{ ok: boolean }>(
    `SELECT to_regclass('core.curriculum_blocks') IS NOT NULL
        AND EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'core' AND table_name = 'curriculum_questions' AND column_name = 'body') AS ok`,
  );
  known.__curriculumBlocks = { ok: !!rows[0]?.ok, at: Date.now() };
  return known.__curriculumBlocks.ok;
}

/** Every live block, in sheet order per level and topic. Empty without the database or before the migration. */
export async function listBlocks(): Promise<Block[]> {
  if (!(await hasBlocks())) return [];
  return cachedBlocks();
}

async function cachedBlocks(): Promise<Block[]> {
  "use cache: remote";
  cacheLife({ stale: 30, revalidate: 60, expire: 900 });
  cacheTag(TAGS.curriculum);
  const { rows } = await getDb().query<{
    id: string;
    level: number;
    topic: string | null;
    position: number;
    step: string;
    rating_step: string;
    pool_note: string;
    ask: string;
    hints: string;
    revisit: string;
    minutes: string;
    expectation: string;
  }>(
    `SELECT b.id, b.level, t.name AS topic, b.position, b.step, b.rating_step, b.pool_note, b.ask, b.hints, b.revisit, b.minutes, b.expectation
     FROM core.curriculum_blocks b LEFT JOIN core.curriculum_topics t ON t.id = b.topic_id
     WHERE NOT b.archived ORDER BY b.level, t.position NULLS FIRST, b.position`,
  );
  return rows.map((r) => ({
    id: r.id,
    level: r.level,
    topic: r.topic,
    position: r.position,
    step: r.step,
    ratingStep: r.rating_step,
    poolNote: r.pool_note,
    ask: r.ask,
    hints: r.hints,
    revisit: r.revisit,
    minutes: r.minutes,
    expectation: r.expectation,
  }));
}

/** The editable rules of a block (its place, step and questions stay as they are). */
export type BlockRulesInput = {
  ratingStep: string;
  ask: string;
  hints: string;
  revisit: string;
  minutes: string;
  expectation: string;
  poolNote: string;
};

/**
 * Saves a block's rules from the Question Bank's "Edit rules". Senior instructors and admins only, like
 * every curriculum change; the change log gets a "block rules" entry (core.log_curriculum_block).
 */
export async function updateBlockRules(user: SessionUser, id: string, rules: BlockRulesInput): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!canEditCurriculum(user)) return { ok: false, error: "Only senior instructors and admins change the curriculum." };
  if (!(await hasBlocks())) return { ok: false, error: "Blocks aren't set up on this database yet." };
  const r = Object.fromEntries(Object.entries(rules).map(([k, v]) => [k, v.replace(/\r\n/g, "\n").trim()])) as BlockRulesInput;
  const { rows } = await withChange(user, "ui", "Question Bank", (db) =>
    db.query<{ id: string }>(
      `UPDATE core.curriculum_blocks
       SET rating_step = $2, ask = $3, hints = $4, revisit = $5, minutes = $6, expectation = $7, pool_note = $8
       WHERE id = $1 AND NOT archived RETURNING id`,
      [id, r.ratingStep, r.ask, r.hints, r.revisit, r.minutes, r.expectation, r.poolNote],
    ),
  );
  if (!rows.length) return { ok: false, error: "That block isn't there any more. Reload the page." };
  expire(TAGS.curriculum);
  return { ok: true };
}

/** Where a new block goes: a level's topic, the subtopic page it shows on (null = the topic page), and its step ("" on Level 0). */
export type BlockPlace = { level: number; topic: string; subtopic: string | null; step: string };

/**
 * "Edit rules" on a step that has no block yet: creates the block with these rules and moves the step's
 * questions (on that subtopic page, not yet in a block) into it, in the order they were added. A block
 * shows on the page its questions are on, so the step needs at least one question first.
 */
export async function createBlockRules(user: SessionUser, place: BlockPlace, rules: BlockRulesInput): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!canEditCurriculum(user)) return { ok: false, error: "Only senior instructors and admins change the curriculum." };
  if (!(await hasBlocks())) return { ok: false, error: "Blocks aren't set up on this database yet." };
  const r = Object.fromEntries(Object.entries(rules).map(([k, v]) => [k, v.replace(/\r\n/g, "\n").trim()])) as BlockRulesInput;
  const where = `level = $1 AND topic = $2 AND subtopic IS NOT DISTINCT FROM $3 AND step = $4 AND block_id IS NULL AND NOT archived`;
  const args = [place.level, place.topic, place.subtopic, place.step];
  const { rows: topic } = await getDb().query<{ id: string }>("SELECT id FROM core.curriculum_topics WHERE level = $1 AND name = $2 AND NOT archived", [place.level, place.topic]);
  if (!topic[0]) return { ok: false, error: "That topic isn't in this level any more. Reload the page." };
  const { rows: count } = await getDb().query<{ n: number }>(`SELECT count(*)::int AS n FROM core.curriculum_questions WHERE ${where}`, args);
  if (!count[0]?.n) return { ok: false, error: "Add a question to this step first, then its rules." };
  await withChange(user, "ui", "Question Bank", async (db) => {
    const { rows } = await db.query<{ id: string }>(
      `INSERT INTO core.curriculum_blocks (level, topic_id, position, step, rating_step, ask, hints, revisit, minutes, expectation, pool_note, created_by)
       VALUES ($1, $2, (SELECT COALESCE(max(position), 0) + 1 FROM core.curriculum_blocks WHERE topic_id = $2), $3, $4, $5, $6, $7, $8, $9, $10, $11)
       RETURNING id`,
      [place.level, topic[0].id, place.step, r.ratingStep, r.ask, r.hints, r.revisit, r.minutes, r.expectation, r.poolNote, user.name],
    );
    await db.query(
      `UPDATE core.curriculum_questions q SET block_id = $5, position = o.n
       FROM (SELECT id, row_number() OVER (ORDER BY created_at, title) AS n FROM core.curriculum_questions WHERE ${where}) o
       WHERE q.id = o.id`,
      [...args, rows[0].id],
    );
  });
  expire(TAGS.curriculum);
  return { ok: true };
}
