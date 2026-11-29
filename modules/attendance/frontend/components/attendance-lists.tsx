/*

Author : Rajveer Sharma
Date : 17 Nov 2026
@ Nxtwave

*/

"use client";

import { useQuery } from "@tanstack/react-query";
import { CalendarX } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { StatusPill } from "@/common/components/chips";
import { EmptyState } from "@/common/components/empty-state";
import { SearchField } from "@/common/components/search-field";
import { searchMatcher } from "@/common/lib/search";
import { cn } from "@/common/lib/utils";
import { buttonVariants } from "@/common/ui/button";
import { Skeleton } from "@/common/ui/skeleton";
import { attendanceApi } from "@nxtone/attendance-ui/api";
import { LoadError } from "@nxtone/attendance-ui/components/states";
import { CATEGORY_INFO, PeriodKindBadge, PeriodStatePill, studentHref } from "@nxtone/attendance-ui/components/students/ui";
import { addDays, formatDate } from "@/common/lib/dates";

const th = "border-b border-border px-3 py-2.5 first:pl-4 last:pr-4";
const td = "border-b border-border px-3 py-2.5 first:pl-4 last:pr-4";
/** No divider under the last row: the card's own border closes the table. */
const tbody = "[&>tr:last-child>td]:border-b-0";

/** The tab's heading and intro, shown at once (before the list loads), like Calendar and Students. */
function ListHeader({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <div>
      <h2 id={id} className="text-xl font-semibold">
        {title}
      </h2>
      <p className="text-[13px] text-muted-foreground">{children}</p>
    </div>
  );
}

export function TermsList() {
  const q = useQuery({ queryKey: ["attendance", "terms"], queryFn: attendanceApi.terms });
  const terms = [...(q.data?.terms ?? [])].reverse();
  return (
    <section aria-labelledby="att-terms-h" className="flex flex-col gap-4">
      <ListHeader id="att-terms-h" title="Terms">
        Only days inside a term count for attendance. Terms can&apos;t overlap, and only one is current.
      </ListHeader>
      {q.isPending ? (
        <Skeleton className="h-40 rounded-xl" />
      ) : q.isError ? (
        <LoadError title="Couldn't load terms" error={q.error} onRetry={() => void q.refetch()} />
      ) : !terms.length ? (
        <EmptyState icon={CalendarX} title="No terms yet" description="Only days inside a term count for DSA attendance, so no day counts until a term is added." />
      ) : (
        <div className="overflow-hidden rounded-xl border border-border bg-card">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-[13px]">
              <caption className="sr-only">Terms</caption>
              <thead>
                <tr className="bg-surface-subtle text-left text-xs text-muted-foreground">
                  <th scope="col" className={th}>Term</th>
                  <th scope="col" className={th}>Starts</th>
                  <th scope="col" className={th}>Ends</th>
                  <th scope="col" className={th}>Status</th>
                </tr>
              </thead>
              <tbody className={tbody}>
                {terms.map((t) => (
                  <tr key={t.id}>
                    <td className={`${td} font-semibold`}>{t.name}</td>
                    <td className={`${td} whitespace-nowrap`}>{formatDate(t.start)}</td>
                    <td className={`${td} whitespace-nowrap`}>{formatDate(t.end)}</td>
                    <td className={td}>{t.is_current ? <StatusPill tone="accent">Current</StatusPill> : <StatusPill>{q.data && t.start > q.data.today ? "Upcoming" : "Past"}</StatusPill>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
}

const daysLabel = (n: number) => (n === 1 ? "DSA attendance day" : "DSA attendance days");

/**
 * Internships that touch today ± 60 days. `canManage` (the people who may open the Students tab) only adds
 * the "assign from a student's page" hint and a Manage shortcut to that student's internship card.
 */
export function InternshipsList({ today, canManage = false }: { today: string; canManage?: boolean }) {
  const q = useQuery({
    queryKey: ["attendance", "internships", today],
    queryFn: () => attendanceApi.internships(addDays(today, -60), addDays(today, 60)),
  });
  const [query, setQuery] = useState("");
  const from = formatDate(addDays(today, -60));
  const to = formatDate(addDays(today, 60));
  const all = q.data?.internships ?? [];
  const match = searchMatcher(query);
  const rows = all.filter((p) => match(p.name, p.niat_id, p.degree, p.section, p.hall_no));
  const manageLink = (p: (typeof rows)[number]) => (
    <Link href={`${studentHref(p.niat_id)}#att-intern-h`} className={buttonVariants({ variant: "ghost", size: "sm" })} aria-label={`Manage ${p.name}'s internship`}>
      Manage
    </Link>
  );
  return (
    <section aria-labelledby="att-intern-list-h" className="flex flex-col gap-4">
      <ListHeader id="att-intern-list-h" title="Internships">
        Internships that touch {from} to {to}. Internship days count as Present. Cancelled internships are not listed.
      </ListHeader>
      {q.isPending ? (
        <Skeleton className="h-60 rounded-xl" />
      ) : q.isError ? (
        <LoadError title="Couldn't load internships" error={q.error} onRetry={() => void q.refetch()} />
      ) : (
        <div className="overflow-hidden rounded-xl border border-border bg-card">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3">
            <p aria-live="polite" className="text-[13px] text-muted-foreground">
              <strong className="tabular text-foreground">{q.data?.current ?? 0}</strong> on internship today · <strong className="tabular text-foreground">{all.length}</strong>{" "}
              {all.length === 1 ? "internship" : "internships"} in the last and next 60 days
              {query.trim() ? ` · ${rows.length} ${rows.length === 1 ? "match" : "matches"}` : null}
            </p>
            {all.length > 6 ? <SearchField label="Search internships" placeholder="Name, NIAT ID, section or hall" value={query} onChange={setQuery} className="w-full max-w-72" /> : null}
          </div>
          {query.trim() && !rows.length ? (
            <div className="p-4">
              <EmptyState title={`No student matches “${query.trim()}”`} />
            </div>
          ) : rows.length ? (
            <>
              <div className="hidden overflow-x-auto sm:block">
                <table className="w-full min-w-[640px] border-collapse text-[13px]">
                  <caption className="sr-only">Internships</caption>
                  <thead>
                    <tr className="bg-surface-subtle text-left text-xs text-muted-foreground">
                      <th scope="col" className={th}>Student</th>
                      <th scope="col" className={th}>Status</th>
                      <th scope="col" className={th}>Group</th>
                      <th scope="col" className={th}>Kind</th>
                      <th scope="col" className={th}>Dates</th>
                      <th scope="col" className={`${th} text-right`}>DSA attendance days</th>
                      {canManage ? (
                        <th scope="col" className={th}>
                          <span className="sr-only">Actions</span>
                        </th>
                      ) : null}
                    </tr>
                  </thead>
                  <tbody className={tbody}>
                    {rows.map((p) => (
                      <tr key={p.id}>
                        <td className={td}>
                          <Link href={`/students/${p.niat_id}`} className="font-semibold hover:text-primary">
                            {p.name}
                          </Link>
                          <div className="text-xs text-muted-foreground">{p.niat_id}</div>
                        </td>
                        <td className={td}>
                          <PeriodStatePill state={p.state} />
                        </td>
                        <td className={td}>
                          {/* Wraps only between parts, never inside "Hall 1". */}
                          <span className="whitespace-nowrap">{p.degree} ·</span> <span className="whitespace-nowrap">{p.section} ·</span>{" "}
                          <span className="whitespace-nowrap">{p.hall_no || "No hall"}</span>
                        </td>
                        <td className={td}>
                          <PeriodKindBadge kind={p.kind} />
                          <div className="mt-0.5 text-xs whitespace-nowrap text-muted-foreground">counts as {CATEGORY_INFO[p.kind].mark.toLowerCase()}</div>
                        </td>
                        <td className={`${td} whitespace-nowrap`}>
                          {formatDate(p.start)} – {formatDate(p.end)}
                        </td>
                        <td className={`${td} text-right tabular`}>{p.attendance_days}</td>
                        {canManage ? <td className={cn(td, "py-1.5 text-right")}>{manageLink(p)}</td> : null}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <ul className="flex flex-col gap-2 p-3 sm:hidden">
                {rows.map((p) => (
                  <li key={p.id} className="flex flex-col gap-1 rounded-lg border border-border p-3">
                    <div className="flex items-start justify-between gap-2">
                      <Link href={`/students/${p.niat_id}`} className="min-w-0 font-semibold break-words hover:text-primary">
                        {p.name}
                      </Link>
                      <PeriodStatePill state={p.state} />
                    </div>
                    <div className="font-mono text-xs break-words text-muted-foreground">
                      {p.niat_id} · {p.degree} · {p.section} · {p.hall_no || "No hall"}
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                      <PeriodKindBadge kind={p.kind} />
                      <span className="text-muted-foreground">counts as {CATEGORY_INFO[p.kind].mark.toLowerCase()}</span>
                      <span className="whitespace-nowrap">
                        {formatDate(p.start)} – {formatDate(p.end)}
                      </span>
                    </div>
                    <div className="flex min-h-7 items-center justify-between gap-2 text-xs text-muted-foreground">
                      <span>
                        <span className="tabular font-semibold text-foreground">{p.attendance_days}</span> {daysLabel(p.attendance_days)}
                      </span>
                      {canManage ? manageLink(p) : null}
                    </div>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <div className="p-4">
              <EmptyState
                title="No internships in this window"
                description={`Nothing between ${from} and ${to}.${canManage ? " Assign an internship from a student's page in the Students tab." : ""}`}
              />
            </div>
          )}
        </div>
      )}
    </section>
  );
}
