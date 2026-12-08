/*

Author : Rajveer Sharma
Date : 17 Nov 2026
@ Nxtwave

*/

import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { StatusPill } from "@/common/components/chips";
import { PageHeader } from "@/common/components/page-header";
import { NewTestForm } from "@/modules/tests/components/admin-tools";
import { Skeleton } from "@/common/ui/skeleton";
import { requireAccess } from "@/common/auth/guard";
import { isAdminRole } from "@/common/auth/roles";
import { formatDate, isRealDate, todayIst } from "@/common/lib/dates";
import type { SearchParamsRecord } from "@/common/lib/url";
import { canCreateTests, getResults, listFormats, listSubmissions, listTests, studentsFor } from "@/modules/tests/data";
import { getRoster, usingSampleData } from "@/common/data/roster";
import { BANDS, bandLabel, bandOf, isCodingTest } from "@/modules/tests/types";

export const metadata = { title: "Weekly Tests" };

const dueLabel = (iso: string) =>
  new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });

async function Content({ searchParams }: { searchParams: Promise<SearchParamsRecord> }) {
  await connection();
  const params = await searchParams;
  const user = await requireAccess("/tests");
  const admin = isAdminRole(user.role);
  const tests = await listTests();
  const myBands = new Set((await getRoster()).filter((s) => s.instructor === user.name).map((s) => bandOf(s.level)));
  const canCreate = canCreateTests(user.role);
  // Instructors see their own bands and all-levels (coding) tests; a senior instructor also sees the tests they created.
  const mine = admin ? tests : tests.filter((t) => t.band === "ALL" || myBands.has(t.band as (typeof BANDS)[number]) || t.createdBy === user.name);
  // Filters (GET): band, and held between two dates (IST, both included).
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
  const band = ([...BANDS, "ALL"] as readonly string[]).includes(one(params.band)) ? one(params.band) : "";
  const from = isRealDate(one(params.from)) ? one(params.from) : "";
  const to = isRealDate(one(params.to)) ? one(params.to) : "";
  const visible = mine.filter((t) => (!band || t.band === band) && (!from || t.heldOn >= from) && (!to || t.heldOn <= to));
  const filtering = !!(band || from || to);
  const now = new Date().toISOString();

  const rows = await Promise.all(
    visible.map(async (t) => {
      // A coding test counts every student (admins enter them all); a weekly test, the instructor's own.
      const students = await studentsFor(t, admin || isCodingTest(t) ? undefined : user.name);
      const results = await getResults(t.id, students.map((s) => s.niatId));
      const subs = await listSubmissions(t.id);
      const instructors = new Set(students.map((s) => s.instructor));
      return {
        test: t,
        students: students.length,
        entered: results.filter(Boolean).length,
        submitted: admin ? [...instructors].filter((i) => subs.some((s) => s.instructor === i)).length : subs.some((s) => s.instructor === user.name) ? 1 : 0,
        of: admin ? instructors.size : 1,
        overdue: t.dueAt < now,
      };
    }),
  );
  const formats = (await listFormats()).map((f) => ({ id: f.id, name: f.name, version: f.versions.at(-1)!.version }));
  const nextNumber = Math.max(0, ...tests.map((t) => Number(t.name.match(/(\d+)$/)?.[1] ?? 0))) + 1;

  return (
    <>
      <PageHeader
        title="Weekly Tests"
        actions={
          <>
            {admin ? (
              <Link href="/tests/formats" className="flex min-h-10 items-center rounded-lg border border-input bg-card px-3.5 text-sm font-semibold hover:bg-muted">
                Result format
              </Link>
            ) : null}
            {usingSampleData() ? <StatusPill>Sample data</StatusPill> : null}
          </>
        }
      />
      {canCreate ? <NewTestForm formats={formats} suggestedName={`Weekly Test ${nextNumber}`} today={todayIst()} canCoding={user.role === "owner" || user.role === "admin"} /> : null}
      <form method="get" className="flex flex-wrap items-end gap-2">
        <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
          Band
          <select name="band" defaultValue={band} className="h-9 rounded-lg border border-input bg-background px-2.5 text-sm text-foreground">
            <option value="">All bands</option>
            {[...BANDS, "ALL"].map((b) => (
              <option key={b} value={b}>
                {bandLabel(b)}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
          Held from
          <input type="date" name="from" defaultValue={from} max={todayIst()} className="h-9 rounded-lg border border-input bg-background px-2.5 text-sm text-foreground" />
        </label>
        <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
          to
          <input type="date" name="to" defaultValue={to} className="h-9 rounded-lg border border-input bg-background px-2.5 text-sm text-foreground" />
        </label>
        <button type="submit" className="h-9 rounded-lg bg-primary px-3.5 text-sm font-medium text-primary-foreground hover:bg-primary/85">
          Apply
        </button>
        {filtering ? (
          <Link href="/tests" className="h-9 px-2 text-sm leading-9 text-primary hover:underline">
            Clear
          </Link>
        ) : null}
        <span className="ml-auto text-[13px] text-muted-foreground">{filtering ? `${visible.length} of ${mine.length} tests` : `${mine.length} test${mine.length === 1 ? "" : "s"}`}</span>
      </form>
      <section aria-label="Tests" className="overflow-hidden rounded-xl border border-border bg-card">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] border-collapse text-[13px]">
            <caption className="sr-only">Weekly Tests</caption>
            <thead>
              <tr className="bg-surface-subtle text-left text-xs text-muted-foreground">
                {["Test", "Band", "Results entered", admin ? "Instructors submitted" : "Status", "Due"].map((h) => (
                  <th key={h} scope="col" className="border-b border-border px-3 py-2.5 first:pl-5 last:pr-5">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map(({ test, students, entered, submitted, of, overdue }) => {
                const coding = isCodingTest(test);
                const done = submitted === of;
                return (
                  <tr key={test.id} className="hover:bg-surface-subtle">
                    <td className="border-b border-muted py-3 pr-3 pl-5">
                      <Link href={`/tests/${test.id}`} className="font-semibold hover:text-primary">
                        {test.name}
                      </Link>
                      <div className="text-xs text-muted-foreground">
                        Held {formatDate(test.heldOn)} ·{" "}
                        <Link href={`/tests/${test.id}/report`} className="font-semibold text-primary hover:text-accent-strong">
                          Report
                        </Link>
                      </div>
                    </td>
                    <td className="border-b border-muted px-3 py-3 font-semibold">{bandLabel(test.band)}</td>
                    <td className="border-b border-muted px-3 py-3 tabular">
                      {entered} / {students}
                    </td>
                    <td className="border-b border-muted px-3 py-3">
                      {coding ? (
                        <StatusPill tone="neutral">Coding test · entered by admins</StatusPill>
                      ) : admin ? (
                        <span className="tabular">
                          {submitted} / {of}
                        </span>
                      ) : done ? (
                        <StatusPill tone="accent">Submitted</StatusPill>
                      ) : (
                        <StatusPill tone={overdue ? "warning" : "neutral"}>{overdue ? "Overdue" : "Open"}</StatusPill>
                      )}
                    </td>
                    <td className={`border-b border-muted py-3 pr-5 pl-3 ${!coding && overdue && !done ? "font-semibold text-warning" : "text-sidebar-foreground"}`}>
                      {coding ? <span className="text-muted-foreground">No due date</span> : dueLabel(test.dueAt)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}

export default function TestsPage({ searchParams }: PageProps<"/tests">) {
  return (
    <Suspense fallback={<Skeleton className="h-[520px] rounded-xl" />}>
      <Content searchParams={searchParams} />
    </Suspense>
  );
}
