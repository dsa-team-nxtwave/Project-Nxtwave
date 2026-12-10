/*

Author : Rajveer Sharma
Date : 16 Nov 2026
@ Nxtwave

*/

import "server-only";
import { cache } from "react";
import { listInteractions } from "@nxtone/interactions-ui/data";
import { getFormatVersion, getResults, studentsFor, studentTestHistory } from "@/modules/tests/data";
import { maxTotal, totalOf } from "@/modules/tests/types";
import { formatDate } from "@/common/lib/dates";
import { coveredLabel, STATUS_LABEL } from "@nxtone/interactions-ui/lib/types";
import { buildStudentDetail } from "@/common/sample-data/student-detail";
import type { RosterStudent } from "@/common/sample-data/roster";
import { authMode } from "@/common/auth/config";
import { cachedRoster, getRoster, getRosterStudent } from "@/common/data/roster";
import { buildStudentDetailFromDb } from "@/modules/students/detail-db";
import { TAGS } from "@/common/data/cache";
import { todayIst } from "@/common/lib/dates";
import { cacheLife, cacheTag } from "next/cache";
import { connection } from "next/server";

/** One student's page from the database, shared by everyone who opens it; expired by writes about them. */
async function cachedDetail(niatId: string, today: string) {
  "use cache: remote";
  cacheLife({ stale: 30, revalidate: 60, expire: 900 });
  cacheTag(TAGS.student(niatId), TAGS.roster, TAGS.interactions, TAGS.curriculum);
  const student = (await cachedRoster(today)).find((s) => s.niatId === niatId.toUpperCase()) ?? null;
  return student ? buildStudentDetailFromDb(student) : null;
}
import type { FlagKey } from "@/common/domain/risk";
import { isStanding, type Standing } from "@/common/domain/standing";
import { matchesSearch } from "@/common/lib/search";
import { BATCHES } from "@/modules/top-k/batches";

/**
 * Students data access. Reads the combined roster (common/data/roster.ts): the
 * database when WEB_DATABASE_URL is set, otherwise the generated sample roster.
 */

export const PAGE_SIZE = 25;
export const SORT_KEYS = ["name", "attendance", "level", "rating", "interaction", "batch"] as const;
export type SortKey = (typeof SORT_KEYS)[number];
/** The direction a column sorts in first. */
export const firstSortDir = (key: SortKey): "asc" | "desc" => (key === "name" || key === "attendance" || key === "batch" ? "asc" : "desc");
export const FLAG_FILTERS = ["any", "attendance", "interaction", "contests", "tests", "level"] as const;
export type FlagFilter = (typeof FLAG_FILTERS)[number];

export type StudentQuery = {
  q?: string;
  college?: string;
  section?: string;
  hall?: string;
  instructor?: string;
  coach?: string;
  level?: string;
  standing?: Standing;
  /** Quick filters, combined: a student must have every one picked ("any" = at least one flag). */
  flag?: FlagFilter[];
  sort?: SortKey;
  dir?: "asc" | "desc";
  page?: number;
};

function one(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

/** Parse and validate URL search params into a query. Unknown values are dropped. */
export function parseStudentQuery(params: Record<string, string | string[] | undefined>): StudentQuery {
  const sort = one(params.sort);
  const flag = one(params.flag);
  const dir = one(params.dir);
  const page = Number(one(params.page));
  return {
    q: one(params.q)?.trim() || undefined,
    college: one(params.college) || undefined,
    section: one(params.section) || undefined,
    hall: one(params.hall) || undefined,
    instructor: one(params.instructor) || undefined,
    level: one(params.level) || undefined,
    standing: isStanding(one(params.standing)) ? (one(params.standing) as Standing) : undefined,
    flag: parseFlags(flag),
    sort: (SORT_KEYS as readonly string[]).includes(sort ?? "") ? (sort as SortKey) : undefined,
    dir: dir === "desc" ? "desc" : dir === "asc" ? "asc" : undefined,
    page: Number.isInteger(page) && page > 1 ? page : 1,
  };
}

/** "attendance,interaction" → both; unknown values dropped; "any" only on its own (the others already imply it). */
export function parseFlags(value: string | undefined): FlagFilter[] | undefined {
  const picked = [...new Set((value ?? "").split(",").filter((f): f is FlagFilter => (FLAG_FILTERS as readonly string[]).includes(f)))];
  const specific = picked.filter((f) => f !== "any");
  const out = specific.length ? specific : picked;
  return out.length ? out : undefined;
}

function hasFlag(s: RosterStudent, f: FlagFilter) {
  return f === "any" ? s.flags.length > 0 : s.flags.includes(f as FlagKey);
}

function matches(s: RosterStudent, q: StudentQuery, ignoreFlag = false) {
  if (q.q && !matchesSearch(q.q, s.name, s.niatId)) return false;
  if (q.college && s.college !== q.college) return false;
  if (q.section && s.section !== q.section) return false;
  if (q.hall && s.hall !== q.hall) return false;
  if (q.instructor && s.instructor !== q.instructor) return false;
  if (q.coach && s.coach !== q.coach) return false;
  if (q.level && String(s.level) !== q.level) return false;
  if (q.standing && s.standing !== q.standing) return false;
  if (!ignoreFlag && q.flag && !q.flag.every((f) => hasFlag(s, f))) return false;
  return true;
}

const SORTERS: Record<Exclude<SortKey, "batch">, (a: RosterStudent, b: RosterStudent) => number> = {
  name: (a, b) => a.name.localeCompare(b.name),
  attendance: (a, b) => (a.attendance30d ?? -1) - (b.attendance30d ?? -1),
  level: (a, b) => a.level - b.level,
  rating: (a, b) => (a.lcRating ?? -1) - (b.lcRating ?? -1),
  interaction: (a, b) => (a.lastInteractionDays ?? 999) - (b.lastInteractionDays ?? 999),
};

export type StudentListResult = {
  rows: RosterStudent[];
  total: number;
  page: number;
  pageCount: number;
  /** Counts per quick filter: how many would show with it added to the filters already applied ("all": none). */
  flagCounts: Record<FlagFilter | "all", number>;
  options: { sections: string[]; halls: string[]; instructors: string[] };
};

const hallNumber = (hall: string) => Number(hall.match(/\d+/)?.[0] ?? Number.MAX_SAFE_INTEGER);

/** `batches`: each student's DSA batch name by NIAT ID, for sorting by batch (without it, that sort is by name). */
export async function listStudents(query: StudentQuery, batches: Map<string, string> | null = null): Promise<StudentListResult> {
  const roster = await getRoster();
  const base = roster.filter((s) => matches(s, query, true));
  const picked = (query.flag ?? []).filter((f) => f !== "any");
  const withFlag = (f: FlagFilter) => base.filter((s) => hasFlag(s, f) && picked.every((p) => hasFlag(s, p))).length;
  const flagCounts = {
    all: base.length,
    ...(Object.fromEntries(FLAG_FILTERS.map((f) => [f, withFlag(f)])) as Record<FlagFilter, number>),
  };
  const filtered = base.filter((s) => matches(s, query));
  const sort = query.sort ?? "name";
  const dir = query.dir ?? firstSortDir(sort);
  const sign = dir === "asc" ? 1 : -1;
  // Titan, Platinum, Diamond; students in no batch stay last either way.
  const batchRank = (s: RosterStudent) => BATCHES.findIndex((b) => b.name === batches?.get(s.niatId));
  const byBatch = (a: RosterStudent, b: RosterStudent) => {
    const [x, y] = [batchRank(a), batchRank(b)];
    return x < 0 || y < 0 ? Number(x < 0) - Number(y < 0) : sign * (x - y);
  };
  filtered.sort((a, b) => (sort === "batch" ? byBatch(a, b) : sign * SORTERS[sort](a, b)) || a.name.localeCompare(b.name));
  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const page = Math.min(query.page ?? 1, pageCount);
  const uniq = (values: string[]) => [...new Set(values)].sort();
  return {
    rows: filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    total: filtered.length,
    page,
    pageCount,
    flagCounts,
    options: {
      sections: uniq(roster.map((s) => s.section)),
      halls: uniq(roster.map((s) => s.hall)).sort((a, b) => hallNumber(a) - hallNumber(b) || a.localeCompare(b)),
      instructors: uniq(roster.map((s) => s.instructor)),
    },
  };
}

/** One student's full record; cached per request so every section can call it. */
export const getStudent = cache(async (niatId: string) => {
  const student = await getRosterStudent(niatId);
  if (!student) return null;
  const fromDb = authMode() === "database";
  if (fromDb) await connection(); // "today" is request-time
  const detail = fromDb ? await cachedDetail(student.niatId, todayIst()) : buildStudentDetail(student);
  if (!detail) return null;

  // Sample data only: rounds logged through the form go on top of the generated ones.
  const logged = fromDb ? [] : (await listInteractions({ niatId: student.niatId })).filter((it) => !it.id.startsWith(`${student.niatId}-r`));
  if (logged.length) {
    detail.interactions.unshift(
      ...logged.map((it) => ({
        id: it.id,
        date: formatDate(it.date),
        round: it.round,
        by: it.takenBy,
        level: `Level ${it.level}`,
        topics: coveredLabel(it.topics, it.subtopics),
        status: STATUS_LABEL[it.status],
        rating: it.rating,
        questions: it.questions.map((q) => `${q.title} (${q.offRoadmap ? "off-roadmap" : (q.step ?? "roadmap")})`).join(", ") || it.tweakedQuestions || "—",
        stepsReached: Object.entries(it.stepsReached).map(([k, v]) => `${k}: ${v}`).join(", ") || "—",
        performedWell: it.performedWell || "—",
        improvementAreas: it.improvementAreas || "—",
        actionItems: it.actionItems || "—",
        transcriptWords: it.transcriptText.trim() ? it.transcriptText.trim().split(/\s+/).length : 0,
      })),
    );
    detail.snapshot.interactions = student.interactions + logged.length;
    detail.snapshot.lastInteraction = formatDate(logged[0].date);
  }

  // Weekly tests come from the entered results (lib/data/tests), not the generated sample.
  const history = (await studentTestHistory(student.niatId)).filter((h) => h.result);
  if (history.length) {
    const list: typeof detail.tests.list = [];
    let labels: string[] = [];
    for (const { test, result } of history) {
      const format = await getFormatVersion(test.formatId, test.version);
      if (!format || !result) continue;
      const marksFields = format.fields.filter((f) => f.type === "marks");
      labels = marksFields.map((f) => `${f.label} /${f.max}`);
      const peers = await getResults(test.id, (await studentsFor(test)).map((s) => s.niatId));
      const peerTotals = peers.map((p) => (p?.present ? totalOf(format.fields, p.values) : null)).filter((t): t is number => t !== null);
      const total = result.present ? totalOf(format.fields, result.values) : null;
      const firstOf = (type: string) => format.fields.find((f) => f.type === type);
      const areasField = firstOf("multi");
      const remarksField = format.fields.find((f) => f.type === "long" && f.required) ?? firstOf("long");
      const nextField = firstOf("single");
      list.push({
        key: test.name.replace("Weekly Test ", "WT"),
        name: test.name,
        date: formatDate(test.heldOn).replace(/ \d{4}$/, ""),
        by: result.enteredBy,
        marks: marksFields.map((f) => (typeof result.values[f.id] === "number" ? (result.values[f.id] as number) : 0)),
        total: total ?? 0,
        classAvg: peerTotals.length ? Math.round(peerTotals.reduce((a, b) => a + b, 0) / peerTotals.length) : 0,
        belowPass: total !== null && total < format.passMark,
        areas: areasField && Array.isArray(result.values[areasField.id]) ? (result.values[areasField.id] as string[]) : [],
        remarks: remarksField && typeof result.values[remarksField.id] === "string" ? (result.values[remarksField.id] as string) : result.present ? "" : "Absent",
        nextStep: nextField && typeof result.values[nextField.id] === "string" ? (result.values[nextField.id] as string) : "None",
      });
      detail.tests.passMark = format.passMark;
      detail.tests.max = maxTotal(format.fields);
    }
    if (list.length) {
      detail.tests.list = list;
      detail.tests.markLabels = labels;
      const counts = new Map<string, number>();
      for (const t of list) for (const a of t.areas) counts.set(a, (counts.get(a) ?? 0) + 1);
      detail.tests.recurringAreas = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([name, count]) => ({ name, count }));
      detail.snapshot.latestTest = list.at(-1)!.total;
      detail.snapshot.testAvg = Math.round((list.reduce((n, t) => n + t.total, 0) / list.length) * 10) / 10;
    }
  }
  return detail;
});

export type StudentDetail = NonNullable<Awaited<ReturnType<typeof getStudent>>>;
