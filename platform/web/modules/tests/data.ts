/*

Author : Rajveer Sharma
Date : 17 Nov 2026
@ Nxtwave

*/

import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { expire, TAGS } from "@/common/data/cache";
import { randomUUID } from "node:crypto";
import { authMode } from "@/common/auth/config";
import type { SessionUser } from "@/common/auth/roles";
import { getRoster } from "@/common/data/roster";
import { getDb } from "@/common/db/pool";
import { addDays } from "@/common/lib/dates";
import { buildStudentDetail } from "@/common/sample-data/student-detail";
import { ROSTER } from "@/common/sample-data/roster";
import {
  bandOf,
  hasTeluguText,
  inBand,
  isCodingTest,
  resultProblems,
  totalOf,
  type AutoFill,
  type Band,
  type FormatField,
  type FormatVersion,
  type ResultFormat,
  type ResultValue,
  type Submission,
  type TestEntry,
  type TestResult,
  type WeeklyTest,
} from "@/modules/tests/types";
import { autofill } from "@/modules/tests/autofill";

/**
 * Weekly tests data access (ARCHITECTURE §4.7). With the database: core.test_formats,
 * core.test_format_versions, core.weekly_tests, core.test_results, core.test_submissions
 * (platform/db/core/migrations/20261117000002). Without it, an in-memory sample for development.
 * Validation and permissions are the same in both; only reads and writes differ.
 */

const fromDb = () => authMode() === "database";

// ---------------------------------------------------------------- sample store

const AREAS = ["Prefix sums", "Hash maps", "Two pointers", "Edge cases", "Time complexity", "Dry run / tracing", "Recursion base cases", "Index boundaries"];
const NEXT_STEPS = ["None", "Extra practice set", "Discuss in next interaction", "Re-test next week", "Escalate to senior instructor"];

const STANDARD_FIELDS: FormatField[] = [
  { id: "f1", label: "MCQ", type: "marks", max: 10, required: true, column: true, help: "" },
  { id: "f2", label: "Coding Q1", type: "marks", max: 20, required: true, column: true, help: "" },
  { id: "f3", label: "Coding Q2", type: "marks", max: 20, required: true, column: true, help: "Partial marks allowed for a correct approach" },
  { id: "f4", label: "Improvement areas", type: "multi", options: AREAS, required: false, column: false, help: "Pick everything that applies" },
  { id: "f5", label: "What went well", type: "long", required: false, column: false, help: "" },
  { id: "f6", label: "Remarks", type: "long", required: true, column: false, help: "Specific mistakes you saw" },
  { id: "f7", label: "Next step", type: "single", options: NEXT_STEPS, required: false, column: false, help: "" },
  { id: "f8", label: "Show feedback to student", type: "yesno", required: false, column: false, help: "Takes effect once student login is on" },
];

const TOPIN_FIELDS: FormatField[] = [
  { id: "f1", label: "Score", type: "marks", max: 50, required: true, column: true, help: "Topin coding score (10 marks per question solved)" },
  { id: "f2", label: "Sitting", type: "single", options: ["28 Nov", "2 Dec re-test"], required: false, column: true, help: "When the student took it" },
];

const TEST_DATES = [
  ["Weekly Test 8", "2026-10-17"],
  ["Weekly Test 9", "2026-10-24"],
  ["Weekly Test 10", "2026-10-31"],
  ["Weekly Test 11", "2026-11-07"],
  ["Weekly Test 12", "2026-11-14"],
] as const;

type Store = { formats: ResultFormat[]; tests: WeeklyTest[]; results: Map<string, TestResult>; submissions: Submission[] };
const g = globalThis as unknown as { __testStore?: Store };
const key = (testId: string, niatId: string) => `${testId}|${niatId}`;

function seed(): Store {
  const formats: ResultFormat[] = [
    {
      id: "standard",
      name: "Standard weekly test",
      versions: [{ version: 3, passMark: 20, fields: STANDARD_FIELDS, publishedBy: "Priya K.", publishedAt: "2026-11-02T10:00:00+05:30" }],
    },
  ];
  const tests: WeeklyTest[] = [];
  for (const band of ["L0", "L1", "L2", "L3+"] as Band[]) {
    TEST_DATES.forEach(([name, heldOn], i) => {
      tests.push({
        id: `wt${8 + i}-${band.replace("+", "plus").toLowerCase()}`,
        name,
        band,
        heldOn,
        dueAt: `${addDays(heldOn, 3)}T18:00:00+05:30`,
        formatId: "standard",
        version: 3,
        createdBy: "Priya K.",
        entry: "instructors",
      });
    });
  }
  // A coding test (Topin): every level, results entered by admins (score of 50, which sitting).
  formats.push({ id: "topin", name: "Topin coding test", versions: [{ version: 1, passMark: 10, fields: TOPIN_FIELDS, publishedBy: "Priya K.", publishedAt: "2026-11-27T10:00:00+05:30" }] });
  tests.push({ id: "wa02-all", name: "Weekly Assessment 02", band: "ALL", entry: "admins", heldOn: "2026-11-28", dueAt: "2026-11-28T23:59:00+05:30", formatId: "topin", version: 1, createdBy: "Priya K." });
  const results = new Map<string, TestResult>();
  const submissions: Submission[] = [];
  for (const s of ROSTER) {
    const band = bandOf(s.level);
    const detail = buildStudentDetail(s);
    detail.tests.list.forEach((t, i) => {
      const test = tests.find((x) => x.band === band && x.name === t.name)!;
      const latest = i === detail.tests.list.length - 1;
      // Weekly Test 12 is still being entered: Karthik S. has a few students left.
      const pending = latest && s.instructor === "Karthik S." && Number(s.niatId.slice(-1)) % 3 === 0;
      if (pending) return;
      results.set(key(test.id, s.niatId), {
        testId: test.id,
        niatId: s.niatId,
        present: true,
        values: {
          f1: t.marks[0],
          f2: t.marks[1],
          f3: t.marks[2],
          f4: t.areas.filter((a) => AREAS.includes(a)),
          f5: "",
          f6: t.remarks,
          f7: NEXT_STEPS.includes(t.nextStep) ? t.nextStep : "None",
          f8: false,
        },
        enteredBy: s.instructor,
        updatedAt: `${addDays(test.heldOn, 2)}T12:00:00+05:30`,
      });
    });
  }
  ROSTER.forEach((s, i) => {
    const present = i % 5 !== 0;
    results.set(key("wa02-all", s.niatId), {
      testId: "wa02-all",
      niatId: s.niatId,
      present,
      values: present ? { f1: ((i * 7) % 6) * 10, f2: i % 4 === 0 ? "2 Dec re-test" : "28 Nov" } : {},
      enteredBy: "Topin import (Priya K.)",
      updatedAt: "2026-12-03T12:00:00+05:30",
    });
  });
  for (const test of tests) {
    if (test.name === "Weekly Test 12" || isCodingTest(test)) continue;
    for (const instructor of new Set(ROSTER.map((s) => s.instructor))) submissions.push({ testId: test.id, instructor, submittedAt: `${test.dueAt}` });
  }
  return { formats, tests, results, submissions };
}

function store(): Store {
  if (!g.__testStore) g.__testStore = seed();
  return g.__testStore;
}

// ---------------------------------------------------------------- database rows

type TestRow = { id: string; name: string; band: Band; held_on: string; due_at: string; format_id: string; version: number; created_by: string; entry: TestEntry };
const TEST_COLUMNS = "id, name, band, held_on::text, due_at, format_id, version, created_by, entry";
const toTest = (r: TestRow): WeeklyTest => ({
  id: r.id,
  name: r.name,
  band: r.band,
  heldOn: r.held_on,
  dueAt: new Date(r.due_at).toISOString(),
  formatId: r.format_id,
  version: r.version,
  createdBy: r.created_by,
  entry: r.entry === "admins" ? "admins" : "instructors",
});

type ResultRow = { test_id: string; niat_id: string; present: boolean; values: Record<string, ResultValue>; entered_by: string; updated_at: string; auto: AutoFill | null; values_te: Record<string, string> | null };
const toResult = (r: ResultRow): TestResult => ({
  testId: r.test_id,
  niatId: r.niat_id,
  present: r.present,
  values: r.values,
  enteredBy: r.entered_by,
  updatedAt: new Date(r.updated_at).toISOString(),
  auto: r.auto ?? null,
  valuesTe: r.values_te ?? null,
});

// ---------------------------------------------------------------- reads

export async function listFormats(): Promise<ResultFormat[]> {
  if (!fromDb()) return store().formats;
  return cachedFormats();
}

async function cachedFormats(): Promise<ResultFormat[]> {
  "use cache: remote";
  cacheLife({ stale: 30, revalidate: 60, expire: 900 });
  cacheTag(TAGS.tests);
  const { rows } = await getDb().query<{ id: string; name: string; versions: (Omit<FormatVersion, "publishedAt"> & { publishedAt: string })[] }>(
    `SELECT f.id, f.name,
            json_agg(json_build_object('version', v.version, 'passMark', v.pass_mark, 'fields', v.fields,
                                       'publishedBy', v.published_by, 'publishedAt', v.published_at) ORDER BY v.version) AS versions
     FROM core.test_formats f JOIN core.test_format_versions v ON v.format_id = f.id
     GROUP BY f.id ORDER BY f.name`,
  );
  return rows.map((r) => ({ ...r, versions: r.versions.map((v) => ({ ...v, publishedAt: new Date(v.publishedAt).toISOString() })) }));
}

export async function getFormatVersion(formatId: string, version?: number) {
  const format = (await listFormats()).find((f) => f.id === formatId);
  if (!format) return null;
  return (version === undefined ? format.versions.at(-1) : format.versions.find((v) => v.version === version)) ?? null;
}

export async function listTests(): Promise<WeeklyTest[]> {
  if (!fromDb()) return [...store().tests].sort((a, b) => b.heldOn.localeCompare(a.heldOn) || a.band.localeCompare(b.band));
  return cachedTests();
}

async function cachedTests(): Promise<WeeklyTest[]> {
  "use cache: remote";
  cacheLife({ stale: 30, revalidate: 60, expire: 900 });
  cacheTag(TAGS.tests);
  const { rows } = await getDb().query<TestRow>(`SELECT ${TEST_COLUMNS} FROM core.weekly_tests ORDER BY held_on DESC, band`);
  return rows.map(toTest);
}

export async function getTest(testId: string): Promise<WeeklyTest | null> {
  if (!fromDb()) return store().tests.find((t) => t.id === testId) ?? null;
  return (await cachedTests()).find((t) => t.id === testId) ?? null;
}

/** Students who sit a test: its band (everyone for an all-levels test), limited to one instructor when given. */
export async function studentsFor(test: WeeklyTest, instructor?: string) {
  return (await getRoster())
    .filter((s) => inBand(test.band, s.level) && (!instructor || s.instructor === instructor))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export async function getResults(testId: string, niatIds: string[]): Promise<(TestResult | null)[]> {
  if (!fromDb()) {
    const s = store();
    return niatIds.map((id) => s.results.get(key(testId, id)) ?? null);
  }
  if (!niatIds.length) return [];
  return cachedResults(testId, niatIds);
}

async function cachedResults(testId: string, niatIds: string[]): Promise<(TestResult | null)[]> {
  "use cache: remote";
  cacheLife({ stale: 30, revalidate: 60, expire: 900 });
  cacheTag(TAGS.tests);
  const { rows } = await getDb().query<ResultRow>(
    `SELECT test_id, niat_id, present, "values", entered_by, updated_at, auto, values_te FROM core.test_results WHERE test_id = $1 AND niat_id = ANY($2::text[])`,
    [testId, niatIds],
  );
  const byId = new Map(rows.map((r) => [r.niat_id, toResult(r)]));
  return niatIds.map((id) => byId.get(id) ?? null);
}

export async function listSubmissions(testId: string): Promise<Submission[]> {
  if (!fromDb()) return store().submissions.filter((x) => x.testId === testId);
  return cachedSubmissions(testId);
}

async function cachedSubmissions(testId: string): Promise<Submission[]> {
  "use cache: remote";
  cacheLife({ stale: 30, revalidate: 60, expire: 900 });
  cacheTag(TAGS.tests);
  const { rows } = await getDb().query<{ test_id: string; instructor: string; submitted_at: string }>(
    "SELECT test_id, instructor, submitted_at FROM core.test_submissions WHERE test_id = $1",
    [testId],
  );
  return rows.map((r) => ({ testId: r.test_id, instructor: r.instructor, submittedAt: new Date(r.submitted_at).toISOString() }));
}

export async function getSubmission(testId: string, instructor: string) {
  return (await listSubmissions(testId)).find((x) => x.instructor === instructor) ?? null;
}

/** A student's results across tests of their band and all-levels tests, oldest first (for the Student page). */
export async function studentTestHistory(niatId: string) {
  const student = (await getRoster()).find((x) => x.niatId === niatId);
  if (!student) return [];
  const tests = (await listTests()).filter((t) => inBand(t.band, student.level));
  const out: { test: WeeklyTest; result: TestResult | null }[] = [];
  for (const test of tests) out.push({ test, result: (await getResults(test.id, [niatId]))[0] });
  return out.sort((a, b) => a.test.heldOn.localeCompare(b.test.heldOn));
}

/** Each student's latest total (present results only), for the interaction form. */
export async function latestTestTotals(niatIds: string[]): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  if (!niatIds.length) return out;
  if (!fromDb()) return out;
  const { rows } = await getDb().query<{ niat_id: string; values: Record<string, ResultValue>; fields: FormatField[] }>(
    `SELECT DISTINCT ON (r.niat_id) r.niat_id, r."values", v.fields
     FROM core.test_results r
     JOIN core.weekly_tests t ON t.id = r.test_id
     JOIN core.test_format_versions v ON v.format_id = t.format_id AND v.version = t.version
     WHERE r.niat_id = ANY($1::text[]) AND r.present
     ORDER BY r.niat_id, t.held_on DESC`,
    [niatIds],
  );
  for (const r of rows) {
    const total = totalOf(r.fields, r.values);
    if (total !== null) out.set(r.niat_id, total);
  }
  return out;
}

// ---------------------------------------------------------------- writes

type Fail = { ok: false; error: string; problems?: Record<string, string[]> };

function canEnter(user: SessionUser, instructor: string) {
  return (user.role === "instructor" || user.role === "senior_instructor") && user.name === instructor;
}

/** A row's Telugu feedback, kept only for text fields with text; null when there is none (or absent). */
function teluguOf(fields: FormatField[], row: { present: boolean; valuesTe?: Record<string, string> }): Record<string, string> | null {
  if (!row.present || !row.valuesTe) return null;
  const out: Record<string, string> = {};
  for (const f of fields) {
    const t = hasTeluguText(f) ? row.valuesTe[f.id]?.trim() : "";
    if (t) out[f.id] = t;
  }
  return Object.keys(out).length ? out : null;
}

export async function saveResults(
  user: SessionUser,
  testId: string,
  rows: { niatId: string; present: boolean; values: Record<string, ResultValue>; valuesTe?: Record<string, string> }[],
): Promise<{ ok: true; saved: number } | Fail> {
  const test = await getTest(testId);
  if (!test) return { ok: false, error: "Test not found." };
  const version = await getFormatVersion(test.formatId, test.version);
  if (!version) return { ok: false, error: "This test's format is missing." };
  const coding = isCodingTest(test);
  if (coding) {
    // A coding (uploaded) test: admins, super admins and Senior SDIs correct any student's result; nobody submits.
    if (!canUploadTests(user.role)) return { ok: false, error: "Coding test results are entered by admins, super admins and Senior SDIs." };
  } else {
    if (!(user.role === "instructor" || user.role === "senior_instructor")) return { ok: false, error: "Results are entered by instructors." };
    if (await getSubmission(testId, user.name)) return { ok: false, error: "You've already submitted. Ask an admin to unlock." };
  }

  const myStudents = await studentsFor(test, coding ? undefined : user.name);
  const mine = new Set(myStudents.map((s) => s.niatId));
  const problems: Record<string, string[]> = {};
  for (const row of rows) {
    if (!mine.has(row.niatId)) return { ok: false, error: coding ? "That student isn't in this test." : "You can only enter results for your own students." };
    // Only check types and ranges on save; required fields are checked on submit.
    const p = resultProblems(version.fields.map((f) => ({ ...f, required: false })), row);
    if (p.length) problems[row.niatId] = p;
  }
  if (Object.keys(problems).length) return { ok: false, error: "Some marks are out of range. Nothing was saved.", problems };

  // Attendance and roadmap progress as of the test, kept with the result (modules/tests/autofill.ts).
  const auto = await autofill(test, myStudents.filter((s) => rows.some((r) => r.niatId === s.niatId)));
  const clean = rows.map((row) => ({
    niatId: row.niatId,
    present: row.present,
    values: Object.fromEntries(version.fields.map((f) => [f.id, row.present ? (row.values[f.id] ?? null) : null])),
    auto: auto.get(row.niatId) ?? null,
    // Telugu wording only for text fields, trimmed; null when there is none.
    valuesTe: teluguOf(version.fields, row),
  }));
  if (fromDb()) {
    // One statement, so either every row is saved or none is.
    await getDb().query(
      `INSERT INTO core.test_results (test_id, niat_id, present, "values", entered_by, auto, values_te)
       SELECT $1, x.niat_id, x.present, x."values", $3, x.auto, x.values_te
       FROM jsonb_to_recordset($2::jsonb) AS x(niat_id text, present boolean, "values" jsonb, auto jsonb, values_te jsonb)
       ON CONFLICT (test_id, niat_id) DO UPDATE
         SET present = EXCLUDED.present, "values" = EXCLUDED."values", entered_by = EXCLUDED.entered_by, auto = EXCLUDED.auto,
             values_te = EXCLUDED.values_te, updated_at = now()`,
      [testId, JSON.stringify(clean.map((r) => ({ niat_id: r.niatId, present: r.present, values: r.values, auto: r.auto, values_te: r.valuesTe }))), user.name],
    );
    expire(TAGS.tests);
  } else {
    const s = store();
    const now = new Date().toISOString();
    for (const row of clean) s.results.set(key(testId, row.niatId), { testId, niatId: row.niatId, present: row.present, values: row.values, enteredBy: user.name, updatedAt: now, auto: row.auto, valuesTe: row.valuesTe });
  }
  return { ok: true, saved: rows.length };
}

export async function submitResults(user: SessionUser, testId: string): Promise<{ ok: true } | Fail> {
  const test = await getTest(testId);
  if (!test) return { ok: false, error: "Test not found." };
  if (isCodingTest(test)) return { ok: false, error: "Uploaded tests aren't submitted; their results come from the upload." };
  if (!canEnter(user, user.name) || (await getSubmission(testId, user.name))) return { ok: false, error: "Nothing to submit." };
  const version = (await getFormatVersion(test.formatId, test.version))!;
  const students = await studentsFor(test, user.name);
  const results = await getResults(testId, students.map((s) => s.niatId));
  const problems: Record<string, string[]> = {};
  students.forEach((s, i) => {
    const r = results[i];
    if (!r) problems[s.niatId] = ["No result entered (or mark the student absent)"];
    else {
      const p = resultProblems(version.fields, r);
      if (p.length) problems[s.niatId] = p;
    }
  });
  if (Object.keys(problems).length) return { ok: false, error: `${Object.keys(problems).length} students still need results.`, problems };
  if (fromDb()) {
    await getDb().query("INSERT INTO core.test_submissions (test_id, instructor) VALUES ($1, $2) ON CONFLICT DO NOTHING", [testId, user.name]);
    expire(TAGS.tests);
  } else {
    store().submissions.push({ testId, instructor: user.name, submittedAt: new Date().toISOString() });
  }
  return { ok: true };
}

export async function unlockResults(user: SessionUser, testId: string, instructor: string): Promise<{ ok: true } | Fail> {
  if (user.role !== "owner" && user.role !== "admin") return { ok: false, error: "Only admins can unlock results." };
  let removed: boolean;
  if (fromDb()) {
    const { rows } = await getDb().query("DELETE FROM core.test_submissions WHERE test_id = $1 AND instructor = $2 RETURNING test_id", [testId, instructor]);
    expire(TAGS.tests);
    removed = rows.length > 0;
  } else {
    const s = store();
    const before = s.submissions.length;
    s.submissions = s.submissions.filter((x) => !(x.testId === testId && x.instructor === instructor));
    removed = before !== s.submissions.length;
  }
  return removed ? { ok: true } : { ok: false, error: "Those results aren't submitted." };
}

/** Who can upload tests (and correct an uploaded test's results): super admins, admins and Senior SDIs. */
export const canUploadTests = (role: SessionUser["role"]) => role === "owner" || role === "admin" || role === "senior_instructor";

export async function createTest(
  user: SessionUser,
  input: { name: string; band: Band; heldOn: string; dueAt: string; formatId: string; entry?: TestEntry },
): Promise<{ ok: true; test: WeeklyTest } | Fail> {
  if (!canUploadTests(user.role)) return { ok: false, error: "Only admins and Senior SDIs add tests." };
  const entry: TestEntry = input.entry === "admins" ? "admins" : "instructors";
  const version = await getFormatVersion(input.formatId);
  if (!version) return { ok: false, error: "Pick a format." };
  if (!input.name.trim() || !/^\d{4}-\d{2}-\d{2}$/.test(input.heldOn)) return { ok: false, error: "Give the test a name and a date." };
  if ((await listTests()).some((t) => t.name.trim().toLowerCase() === input.name.trim().toLowerCase() && t.band === input.band)) {
    return { ok: false, error: `${input.band} already has a test called "${input.name.trim()}".` };
  }
  const test: WeeklyTest = { id: randomUUID().slice(0, 8), name: input.name.trim(), band: input.band, heldOn: input.heldOn, dueAt: input.dueAt, formatId: input.formatId, version: version.version, createdBy: user.name, entry };
  if (fromDb()) {
    try {
      await getDb().query(
        "INSERT INTO core.weekly_tests (id, name, band, held_on, due_at, format_id, version, created_by, entry) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)",
        [test.id, test.name, test.band, test.heldOn, test.dueAt, test.formatId, test.version, test.createdBy, test.entry],
      );
    expire(TAGS.tests);
    } catch (err) {
      if ((err as { code?: string }).code === "23505") return { ok: false, error: `${input.band} already has a test called "${test.name}".` };
      throw err;
    }
  } else {
    store().tests.push(test);
  }
  return { ok: true, test };
}

/** One row of an uploaded sheet, as the browser read it (modules/tests/components/upload-test.tsx). */
export type UploadRow = { niatId: string; name: string; score: number | null; present: boolean };
export type UploadCheck = {
  matched: number;
  absent: number;
  /** Sheet rows that matched no student, or more than one (by name). */
  unmatched: { name: string; reason: string }[];
  /** Students who appear more than once: their best score is kept. */
  repeats: number;
  scoreField: string;
};

/** Sheet names compared without case, accents, dots or word order. */
const nameKey = (s: string) =>
  s
    .normalize("NFKD")
    .replace(/[^\p{L} ]/gu, " ")
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);

/** The format coding tests use: the Topin coding test (Score /50, pass mark 10), else the first with a marks field. */
export async function uploadFormat() {
  const formats = await listFormats();
  const pick = formats.find((f) => f.id === "topin") ?? formats.find((f) => f.versions.at(-1)?.fields.some((x) => x.type === "marks"));
  const version = pick?.versions.at(-1);
  const score = version?.fields.find((f) => f.type === "marks");
  return pick && version && score ? { id: pick.id, version, score } : null;
}

/** A new weekly coding test (every level, results uploaded by admins, super admins and Senior SDIs). */
export async function createCodingTest(user: SessionUser, input: { name: string; heldOn: string }): Promise<{ ok: true; test: WeeklyTest } | Fail> {
  if (!canUploadTests(user.role)) return { ok: false, error: "Only admins, super admins and Senior SDIs create tests." };
  const format = await uploadFormat();
  if (!format) return { ok: false, error: "No result format with a score is set up." };
  const name = input.name.trim();
  if ((await listTests()).some((t) => t.name.trim().toLowerCase() === name.toLowerCase())) return { ok: false, error: `A test called "${name}" already exists.` };
  return createTest(user, { name, band: "ALL", heldOn: input.heldOn, dueAt: `${input.heldOn}T23:59:00+05:30`, formatId: format.id, entry: "admins" });
}

/**
 * A coding test's results from an uploaded sheet (Excel or CSV; the template or a Topin export). Students are found by
 * NIAT ID, else by name (exact, then the sheet name being part of exactly one full name). A student listed more than
 * once keeps their best score; a blank score or "not attempted" is Absent. Students not in the sheet keep what they
 * have. Everything is checked before anything is written; `commit: false` only reports what would happen.
 */
export async function uploadResults(user: SessionUser, testId: string, rows: UploadRow[], commit: boolean): Promise<{ ok: true; check: UploadCheck } | Fail> {
  if (!canUploadTests(user.role)) return { ok: false, error: "Only admins, super admins and Senior SDIs upload results." };
  const test = await getTest(testId);
  if (!test) return { ok: false, error: "Test not found." };
  if (!isCodingTest(test)) return { ok: false, error: "Results can be uploaded only for weekly coding tests." };
  const version = await getFormatVersion(test.formatId, test.version);
  const scoreField = version?.fields.find((f) => f.type === "marks");
  if (!version || !scoreField) return { ok: false, error: "This test's format has no score field." };
  if (!rows.length) return { ok: false, error: "The sheet has no rows." };

  const roster = await studentsFor(test);
  const byId = new Map(roster.map((s) => [s.niatId, s]));
  const keyed = roster.map((s) => ({ s, tokens: nameKey(s.name) }));
  const exact = new Map<string, typeof roster>();
  for (const k of keyed) {
    const key = [...k.tokens].sort().join(" ");
    exact.set(key, [...(exact.get(key) ?? []), k.s]);
  }
  const find = (row: UploadRow): { id?: string; reason?: string } => {
    const id = row.niatId.trim().toUpperCase();
    if (id) return byId.has(id) ? { id } : { reason: `${id} isn't an active student` };
    const tokens = nameKey(row.name);
    if (!tokens.length) return { reason: "No NIAT ID or name" };
    const hits = exact.get([...tokens].sort().join(" ")) ?? [];
    if (hits.length === 1) return { id: hits[0].niatId };
    if (hits.length > 1) return { reason: `${hits.length} students have this name` };
    const part = keyed.filter((k) => tokens.every((t) => k.tokens.includes(t)));
    if (part.length === 1) return { id: part[0].s.niatId };
    return { reason: part.length ? `${part.length} students match this name` : "No student with this name" };
  };

  const best = new Map<string, { present: boolean; score: number | null }>();
  const unmatched: UploadCheck["unmatched"] = [];
  let repeats = 0;
  for (const row of rows) {
    const hit = find(row);
    if (!hit.id) {
      unmatched.push({ name: row.name || row.niatId, reason: hit.reason! });
      continue;
    }
    const took = row.present && row.score !== null;
    const prev = best.get(hit.id);
    if (prev) repeats++;
    if (!prev || (took && (!prev.present || (prev.score ?? -1) < row.score!))) best.set(hit.id, { present: took, score: took ? row.score : null });
  }
  const results = [...best].map(([niatId, r]) => ({ niatId, present: r.present, values: { [scoreField.id]: r.present ? r.score : null } as Record<string, ResultValue> }));
  if (!results.length) return { ok: false, error: "No row in the sheet matched a student. Check that it has a NIAT ID or name column." };
  const bad = results.filter((r) => resultProblems(version.fields.map((f) => ({ ...f, required: false })), r).length);
  if (bad.length) {
    const s = bad[0];
    return { ok: false, error: `${bad.length} score${bad.length === 1 ? " is" : "s are"} outside 0–${scoreField.max ?? "?"} (e.g. ${byId.get(s.niatId)?.name}: ${s.values[scoreField.id]}). Nothing was saved.` };
  }
  const check: UploadCheck = { matched: results.length, absent: results.filter((r) => !r.present).length, unmatched, repeats, scoreField: scoreField.label };
  if (!commit) return { ok: true, check };
  const saved = await saveResults(user, testId, results);
  return saved.ok ? { ok: true, check } : saved;
}

export async function publishFormat(user: SessionUser, formatId: string, input: { passMark: number; fields: FormatField[] }): Promise<{ ok: true; version: number } | Fail> {
  if (user.role !== "owner" && user.role !== "admin") return { ok: false, error: "Only admins change the result format." };
  const format = (await listFormats()).find((f) => f.id === formatId);
  if (!format) return { ok: false, error: "Format not found." };
  if (!input.fields.length) return { ok: false, error: "Add at least one field." };
  if (input.fields.some((f) => !f.label.trim())) return { ok: false, error: "Every field needs a name." };
  if (input.fields.some((f) => f.type === "marks" && (!f.max || f.max < 1))) return { ok: false, error: "Every marks field needs max marks of at least 1." };
  if (input.fields.some((f) => (f.type === "single" || f.type === "multi") && !(f.options ?? []).length)) return { ok: false, error: "Choice fields need at least one option." };
  const total = input.fields.filter((f) => f.type === "marks").reduce((n, f) => n + (f.max ?? 0), 0);
  if (input.passMark < 0 || input.passMark > total) return { ok: false, error: `Pass mark must be between 0 and ${total}.` };
  if (fromDb()) {
    const { rows } = await getDb().query<{ version: number }>(
      `INSERT INTO core.test_format_versions (format_id, version, pass_mark, fields, published_by)
       SELECT $1, COALESCE(max(version), 0) + 1, $2, $3::jsonb, $4 FROM core.test_format_versions WHERE format_id = $1
       RETURNING version`,
      [formatId, input.passMark, JSON.stringify(input.fields), user.name],
    );
    expire(TAGS.tests);
    return { ok: true, version: rows[0].version };
  }
  const version = (format.versions.at(-1)?.version ?? 0) + 1;
  format.versions.push({ version, passMark: input.passMark, fields: input.fields, publishedBy: user.name, publishedAt: new Date().toISOString() });
  return { ok: true, version };
}
