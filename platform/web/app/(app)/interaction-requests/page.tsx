/*

Author : Rajveer Sharma
Date : 30 Nov 2026
@ Nxtwave

*/

import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { StatusPill } from "@/common/components/chips";
import { Dropdown } from "@/common/components/dropdown";
import { EmptyState } from "@/common/components/empty-state";
import { PageHeader } from "@/common/components/page-header";
import { PeriodPicker, readPeriod, type Period } from "@/common/components/period-picker";
import { SectionCard } from "@/common/components/section-card";
import { FilterPanel } from "@/common/components/filter-panel";
import { MultiDropdown } from "@/common/components/multi-dropdown";
import { X } from "lucide-react";
import { StatCard } from "@/common/components/stat-card";
import { DailyBars } from "@/common/components/charts";
import { SyncedLiveForm } from "@/common/components/synced-live-form";
import { requireAccess } from "@/common/auth/guard";
import { isAdminRole, type SessionUser } from "@/common/auth/roles";
import { todayIst } from "@/common/lib/dates";
import { cn } from "@/common/lib/utils";
import { withParams, type SearchParamsRecord } from "@/common/lib/url";
import { Skeleton } from "@/common/ui/skeleton";
import {
  adminList,
  listSlots,
  inactiveCount,
  pendingApprovalCount,
  teamOverview,
  managedSeniors,
  type Viewer,
  performance,
  cooldownList,
  exceptionList,
  slotPassedCount,
  requestsAvailable,
  requestsSetup,
  slotHosts,
  staffChoices,
  type AdminFilter,
  staffRaiseOptions,
  staffRaisedCount,
} from "@nxtone/interactions-ui/requests/data";
import { OpenRequestButton, OpenRequestOnLoad, QueueTab, RequestStatusPill } from "@nxtone/interactions-ui/requests/components/queue";
import { SlotsPanel } from "@nxtone/interactions-ui/requests/components/slots";
import { CooldownsPanel } from "@nxtone/interactions-ui/requests/components/cooldowns";
import { SetupNotice } from "@nxtone/interactions-ui/requests/components/setup-notice";
import { StaffRaise } from "@nxtone/interactions-ui/requests/components/staff-raise";
import { at, slotLabel } from "@nxtone/interactions-ui/requests/components/format";
import { REQUEST_STATUSES, STATUS_LABEL, topicLabel } from "@nxtone/interactions-ui/requests/lib/types";

export const metadata = { title: "Interaction Requests" };

type TabDef = { key: string; label: string; intro: string; empty: string; queue?: string; allClosed?: boolean; filters?: boolean };

/** Each role's tabs (the spec's SDI, Senior SDI, coach and admin views). */
function tabsFor(user: SessionUser, approvals: number, inactive: number): TabDef[] {
  const pend = approvals ? ` (${approvals})` : "";
  const idle = inactive ? ` (${inactive})` : "";
  const inactiveIntro = "Open requests with no action for 48 hours (for a booked slot, counted from its time). You get a message for each; nothing is reassigned or closed automatically.";
  if (isAdminRole(user.role))
    return [
      { key: "all", label: "All requests", intro: "Every request, filtered on the server. Open one for its full history and feedback.", empty: "" },
      { key: "performance", label: "Performance", intro: "How the team is doing: interactions completed, how long students wait, refusals, 48-hour escalations and students' ratings. Each closed request counts for the SDI who had it when it closed.", empty: "" },
      { key: "approvals", label: `Pending approvals${pend}`, intro: "Every outcome waiting for approval, including POCs with no Senior SDI (only admins approve those).", empty: "Nothing is waiting for approval.", queue: "approvals" },
      { key: "inactive", label: `Inactive requests${idle}`, intro: inactiveIntro, empty: "No inactive requests.", queue: "inactive" },
      { key: "slots", label: "Slots", intro: "Every POC's slots.", empty: "" },
      { key: "cooldowns", label: "Cooldowns", intro: "Students in their 5-day gap after a completed interaction. An exception lets one raise the next request sooner, once.", empty: "" },
    ];
  if (user.role === "senior_instructor")
    return [
      { key: "overview", label: "Team overview", intro: "Each SDI in your team (and you) at a glance: open work now, and the last 7 days.", empty: "" },
      { key: "performance", label: "Performance", intro: "How the team is doing: interactions completed, how long students wait, refusals, 48-hour escalations and students' ratings. Each closed request counts for the SDI who had it when it closed.", empty: "" },
      { key: "team", label: "Team queue", intro: "Open requests of your team's students (and your own students), nearest first.", empty: "No open requests in your team.", queue: "team", filters: true },
      { key: "request", label: "Request a student", intro: REQUEST_INTRO, empty: "" },
      { key: "approvals", label: `Pending refusal approvals${pend}`, intro: "Not taken outcomes from your team, waiting for you. Approve to close it, or reject (with a reason) to send it back, to the same SDI or anyone else.", empty: "Nothing is waiting for your approval.", queue: "approvals" },
      { key: "ongoing", label: "Ongoing", intro: "Interactions your team has started.", empty: "Nothing is ongoing.", queue: "inprogress" },
      { key: "completed", label: "Completed", intro: "Taken and logged.", empty: "No completed requests yet.", queue: "fulfilled" },
      { key: "inactive", label: `Inactive requests${idle}`, intro: inactiveIntro, empty: "No inactive requests in your team.", queue: "inactive" },
      { key: "slots", label: "Team slots", intro: "Your slots and your team's.", empty: "" },
      { key: "cooldowns", label: "Cooldowns", intro: "Students in their 5-day gap after a completed interaction. An exception lets one raise the next request sooner, once.", empty: "" },
      { key: "fulfilled", label: "History", intro: "Closed requests: completed, not taken, missed and cancelled.", empty: "No closed requests yet.", queue: "fulfilled", allClosed: true },
    ];
  if (user.role === "instructor")
    return [
      { key: "upcoming", label: "Upcoming / My queue", intro: "Your students' requests waiting to be picked up: Ready first, then by slot time. Postponed ones come back at their new time.", empty: "No requests waiting. They appear here as students raise them.", queue: "upcoming" },
      { key: "request", label: "Request a student", intro: REQUEST_INTRO, empty: "" },
      { key: "inprogress", label: "In progress", intro: "Interactions you've started. Log it (Mark taken) or mark it not taken.", empty: "Nothing in progress.", queue: "inprogress" },
      { key: "completed", label: "Completed", intro: "Taken and logged. No approval needed; the student's 5-day gap starts here.", empty: "No completed requests yet.", queue: "fulfilled" },
      { key: "nottaken", label: "Not taken", intro: "Your refusals: waiting for your Senior SDI's approval, or approved (Not taken / No-show).", empty: "Nothing here.", queue: "nottaken" },
      { key: "history", label: "History", intro: "Every request of your students, newest first.", empty: "No requests yet.", queue: "history" },
      { key: "slots", label: "My slots", intro: "One-hour times students can book with you (IST).", empty: "" },
    ];
  return [
    { key: "team", label: "Open requests", intro: "Open requests of the students you coach (read-only).", empty: "None of your students has an open request.", queue: "team" },
    { key: "closed", label: "Closed", intro: "Closed requests of the students you coach, with any feedback.", empty: "No closed requests yet.", queue: "closed" },
  ];
}

/** Request a student: the tab's line under the header. */
const REQUEST_INTRO = "Ask one of your students for an interaction (Senior SDIs: also your team's). It becomes a normal request that you take; the student sees it on their page and can mark Ready, postpone or cancel it.";

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || undefined;

/**
 * A load that failed: admins see the database's own message (code and text) so the cause can be
 * fixed without digging through server logs; everyone else gets a plain line. Also logged on the server.
 */
function LoadFailed({ user, error, what }: { user: SessionUser; error: unknown; what: string }) {
  const e = error as { code?: string; message?: string };
  console.error(`[interaction-requests] couldn't load ${what}:`, error);
  return (
    <section role="alert" className="flex flex-col gap-1.5 rounded-xl border border-destructive/40 bg-destructive/5 px-5 py-4 text-sm">
      <h2 className="font-semibold">Couldn&apos;t load {what}</h2>
      {isAdminRole(user.role) ? (
        <p className="break-words">
          Database said{e.code ? <> (code <b>{e.code}</b>)</> : null}: <code className="rounded bg-card px-1 py-0.5 text-xs">{String(e.message ?? error).slice(0, 500)}</code>
        </p>
      ) : (
        <p>Please try again in a moment. If it keeps happening, tell an admin.</p>
      )}
    </section>
  );
}

async function Content({ searchParams }: { searchParams: Promise<SearchParamsRecord> }) {
  await connection();
  const user = await requireAccess("/interaction-requests");
  const params = await searchParams;
  if (!requestsAvailable()) {
    return (
      <>
        <PageHeader title="Interaction Requests" />
        <EmptyState title="Interaction requests need the database" description="This copy of NxtOne runs on sample data, so requests can't be raised or worked here." />
      </>
    );
  }
  // The database isn't ready (migration not run, or no access for the app's user): say what's missing.
  const setup = await requestsSetup();
  if (!setup.ready) {
    return (
      <>
        <PageHeader title="Interaction Requests" />
        <SetupNotice setup={setup} details={isAdminRole(user.role)} />
      </>
    );
  }
  // A manager (an admin with Senior SDIs reporting to them) starts on their teams; "Everyone" is one click away.
  const managing = isAdminRole(user.role) ? await managedSeniors(user) : [];
  const everyone = !managing.length || one(params.scope) === "all";
  const viewer: Viewer = everyone ? user : { ...user, managerOf: managing.map((m) => m.id) };
  /** Links keep the "Everyone" choice (My Senior SDIs is the default). */
  const link = (extra: Record<string, string>) => withParams("/interaction-requests", {}, { ...(managing.length && everyone ? { scope: "all" } : {}), ...extra });
  let approvals = 0;
  let passed = 0;
  let inactive = 0;
  let bySdi = { total: 0, open: 0 };
  try {
    approvals = await pendingApprovalCount(viewer);
    passed = await slotPassedCount(viewer);
    inactive = await inactiveCount(viewer);
    bySdi = await staffRaisedCount(viewer);
  } catch (error) {
    return (
      <>
        <PageHeader title="Interaction Requests" />
        <LoadFailed user={user} error={error} what="pending approvals" />
      </>
    );
  }
  const tabs = tabsFor(user, approvals, inactive);
  const tab = tabs.find((t) => t.key === one(params.tab)) ?? tabs[0];
  // From a notification (?request=…): that request opens straight away (the drawer checks it's yours to see).
  const fromLink = one(params.request);

  return (
    <>
      {fromLink && /^\d{1,18}$/.test(fromLink) ? <OpenRequestOnLoad id={fromLink} /> : null}
      <PageHeader
        title="Interaction Requests"
        actions={
          approvals || passed || inactive || bySdi.total ? (
            <span className="flex flex-wrap items-center gap-2">
              {bySdi.total ? (
                <Link
                  href={link({ tab: "all", raised: "staff" })}
                  title="Requests SDIs raised for their students (Request a student)"
                  className="rounded-full focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                >
                  <StatusPill tone="accent">
                    {bySdi.total} requested by SDIs{bySdi.open ? ` · ${bySdi.open} open` : ""}
                  </StatusPill>
                </Link>
              ) : null}
              {inactive ? (
                <Link
                  href={link({ tab: "inactive" })}
                  className="rounded-full focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                >
                  <StatusPill tone="danger">{inactive} inactive for 48 h</StatusPill>
                </Link>
              ) : null}
              {passed ? (
                <Link
                  href={isAdminRole(user.role) ? link({ tab: "all", status: "slot_passed" }) : link({ tab: "team" })}
                  className="rounded-full focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                >
                  <StatusPill tone="danger">{passed} slot{passed === 1 ? "" : "s"} passed, not started</StatusPill>
                </Link>
              ) : null}
              {approvals ? <StatusPill tone="warning">{approvals} waiting for approval</StatusPill> : null}
            </span>
          ) : null
        }
      />
      <nav aria-label="Request views" className="flex gap-1 overflow-x-auto border-b border-border [scrollbar-width:none]">
        {tabs.map((t) => (
          <Link
            key={t.key}
            href={link({ tab: t.key })}
            aria-current={t.key === tab.key ? "page" : undefined}
            className={cn(
              "flex min-h-10 shrink-0 items-center border-b-2 px-3 text-[13px] font-semibold whitespace-nowrap",
              t.key === tab.key ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            {t.label}
          </Link>
        ))}
      </nav>
      {managing.length ? (
        <nav aria-label="Whose requests" className="flex flex-wrap items-center gap-1.5 text-[13px]">
          {[
            { all: false, label: `My Senior SDIs (${managing.length})`, title: managing.map((m) => m.name).join(", ") },
            { all: true, label: "Everyone", title: "Every team" },
          ].map((o) => (
            <Link
              key={o.label}
              title={o.title}
              href={withParams("/interaction-requests", {}, { tab: tab.key, ...(o.all ? { scope: "all" } : {}) })}
              aria-current={o.all === everyone ? "page" : undefined}
              className={cn(
                "rounded-full border px-3 py-1 font-semibold",
                o.all === everyone ? "border-primary bg-primary/10 text-foreground" : "border-border text-muted-foreground hover:text-foreground",
              )}
            >
              {o.label}
            </Link>
          ))}
          {!everyone ? <span className="text-muted-foreground">· {managing.map((m) => m.name).join(", ")} and their SDIs</span> : null}
        </nav>
      ) : null}
      <p className="-mt-2 text-[13px] text-muted-foreground">{tab.intro}</p>
      {tab.key === "performance" ? (
        <Performance user={viewer} period={readPeriod(params, todayIst(), [1], 1)} keepAll={!!managing.length && everyone} />
      ) : tab.key === "overview" ? (
        <TeamOverview user={user} />
      ) : tab.key === "request" ? (
        <RequestStudent user={user} />
      ) : tab.key === "cooldowns" ? (
        <Cooldowns user={viewer} />
      ) : tab.key === "slots" ? (
        <Slots user={viewer} />
      ) : tab.key === "all" ? (
        <AdminTable user={viewer} params={params} keepAll={!!managing.length && everyone} />
      ) : (
        <QueueTab
          key={tab.key + String(everyone)}
          tab={tab.queue!}
          allClosed={tab.allClosed}
          empty={tab.empty}
          showPoc={user.role !== "instructor"}
          filters={tab.filters}
          everyone={!!managing.length && everyone}
        />
      )}
    </>
  );
}

/** Minutes as "45 min", "3 h 10 min" or "2.5 days". */
function duration(min: number | null): string {
  if (min === null) return "—";
  if (min < 60) return `${min} min`;
  if (min < 48 * 60) return `${Math.floor(min / 60)} h${min % 60 ? ` ${min % 60} min` : ""}`;
  return `${(min / 1440).toFixed(1)} days`;
}
/** Refusals not yet decided. */
const waiting = (r: { refusals: number; refusalsApproved: number; refusalsRejected: number }) => r.refusals - r.refusalsApproved - r.refusalsRejected;
const refusalLine = (r: { refusals: number; refusalsApproved: number; refusalsRejected: number }) =>
  r.refusals ? `${r.refusals} (${r.refusalsApproved} ✓ · ${r.refusalsRejected} ✗${waiting(r) ? ` · ${waiting(r)} waiting` : ""})` : "0";
const pct = (v: number | null) => (v === null ? "—" : `${Math.round(v * 100)}%`);
const dayLabel = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });

/** The team's results over 7 / 30 / 90 days: headline tiles, completed per day, and one row per SDI. */
async function Performance({ user, period, keepAll }: { user: SessionUser; period: Period; keepAll?: boolean }) {
  let perf: Awaited<ReturnType<typeof performance>>;
  try {
    perf = await performance(user, period);
  } catch (error) {
    return <LoadFailed user={user} error={error} what="performance" />;
  }
  if (!perf) return null;
  const t = perf.team;
  const closed = t.completed + t.notTaken + t.missed;
  const cols: { label: string; value: (r: typeof t) => string; hint?: string; bad?: (r: typeof t) => boolean }[] = [
    { label: "Completed", value: (r) => String(r.completed) },
    { label: "Not taken", value: (r) => String(r.notTaken) },
    { label: "Missed", value: (r) => String(r.missed), hint: "Approved no-shows" },
    { label: "Completion", value: (r) => pct(r.completionRate), hint: "Completed out of all closed" },
    { label: "Wait to start", value: (r) => duration(r.medianWaitMin), hint: "Median, from raised (or the slot's time)" },
    { label: "Start to done", value: (r) => duration(r.medianTakeMin), hint: "Median, from Start to the log saved" },
    { label: "Refusals", value: (r) => refusalLine(r), hint: "Submitted (approved ✓ · rejected ✗ · still waiting)" },
    { label: "48 h escalations", value: (r) => String(r.escalations), bad: (r) => r.escalations > 0 },
    { label: "Rating", value: (r) => (r.ratingAvg === null ? "—" : `${r.ratingAvg.toFixed(1)} (${r.ratings})`), hint: "Students' average out of 5" },
  ];
  return (
    <div className="flex flex-col gap-4">
      <PeriodPicker period={period} basePath="/interaction-requests" keep={{ tab: "performance", ...(keepAll ? { scope: "all" } : {}) }} presets={[1]} today={todayIst()} />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Interactions completed" value={String(t.completed)} sub={closed ? `${pct(t.completionRate)} of ${closed} closed requests` : "No closed requests yet"} />
        <StatCard label="Median wait to start" value={duration(t.medianWaitMin)} sub="From raised, or from a booked slot's time" />
        <StatCard
          label="Refusals"
          value={String(t.refusals)}
          sub={`${t.refusalsApproved} approved · ${t.refusalsRejected} rejected${waiting(t) ? ` · ${waiting(t)} waiting` : ""} · decided in ${duration(perf.medianDecisionMin)} (median)`}
        />
        <StatCard
          label="Students' rating"
          value={t.ratingAvg === null ? "—" : `${t.ratingAvg.toFixed(1)} / 5`}
          sub={`${t.ratings} rating${t.ratings === 1 ? "" : "s"} · ${t.escalations} 48-hour escalation${t.escalations === 1 ? "" : "s"}`}
          trend={t.escalations ? "bad" : "neutral"}
        />
      </div>
      <SectionCard title="Interactions Completed per Day">
        <DailyBars data={perf.daily.map((d) => ({ day: d.day, label: dayLabel.format(new Date(`${d.day}T00:00:00Z`)), value: d.value }))} valueLabel="Completed" height={200} />
      </SectionCard>
      <SectionCard title="By SDI" bodyClassName="px-0 pb-0">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[980px] border-separate border-spacing-0 text-sm">
            <thead>
              <tr className="bg-surface-subtle text-left text-xs text-muted-foreground">
                <th scope="col" className="border-b border-border py-2.5 pr-3 pl-5 font-semibold">
                  SDI
                </th>
                {cols.map((c) => (
                  <th key={c.label} scope="col" title={c.hint} className="border-b border-border px-3 py-2.5 text-right font-semibold last:pr-5">
                    {c.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {[...perf.rows, t].map((r) => (
                <tr key={r.sdiId ?? "team"} className={r.sdiId ? "hover:bg-surface-subtle" : "bg-surface-subtle"}>
                  <th scope="row" className="border-b border-muted py-2.5 pr-3 pl-5 text-left font-semibold">
                    {r.sdiId ? r.sdiName : isAdminRole(user.role) ? "Everyone" : "Team"}
                    {r.self ? <span className="ml-1.5 text-xs font-normal text-muted-foreground">(you)</span> : null}
                  </th>
                  {cols.map((c) => (
                    <td key={c.label} className={cn("border-b border-muted px-3 py-2.5 text-right whitespace-nowrap tabular last:pr-5", c.bad?.(r) ? "font-bold text-destructive" : r.sdiId ? "" : "font-semibold")}>
                      {c.value(r)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="px-5 py-3 text-xs text-muted-foreground">
          Column headings explain each figure on hover. Times are medians, so one long wait doesn&apos;t skew them. The team is who reports to you today; a request
          counts for the SDI who had it when it closed.
        </p>
      </SectionCard>
    </div>
  );
}

/** One row per SDI in the Senior SDI's team: open work now and the last 7 days, linking to the lists. */
async function TeamOverview({ user }: { user: SessionUser }) {
  let rows: Awaited<ReturnType<typeof teamOverview>>;
  try {
    rows = await teamOverview(user);
  } catch (error) {
    return <LoadFailed user={user} error={error} what="the team overview" />;
  }
  if (!rows.length) return <EmptyState title="Nobody reports to you yet" description="SDIs appear here once an admin sets you as their Senior SDI." />;
  const sum = (k: "waiting" | "inProgress" | "pendingApproval" | "inactive" | "completed7d" | "notTaken7d") => rows.reduce((n, r) => n + r[k], 0);
  const cols: { key: "waiting" | "inProgress" | "pendingApproval" | "inactive" | "completed7d" | "notTaken7d"; label: string; tab: string }[] = [
    { key: "waiting", label: "Waiting", tab: "team" },
    { key: "inProgress", label: "In progress", tab: "ongoing" },
    { key: "pendingApproval", label: "Refusals to approve", tab: "approvals" },
    { key: "inactive", label: "Inactive 48 h", tab: "inactive" },
    { key: "completed7d", label: "Completed (7 days)", tab: "completed" },
    { key: "notTaken7d", label: "Not taken (7 days)", tab: "fulfilled" },
  ];
  return (
    <SectionCard title="Team Overview" bodyClassName="px-0 pb-0">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[720px] border-separate border-spacing-0 text-sm">
          <thead>
            <tr className="bg-surface-subtle text-left text-xs text-muted-foreground">
              <th scope="col" className="border-b border-border py-2.5 pr-3 pl-5 font-semibold">
                SDI
              </th>
              {cols.map((c) => (
                <th key={c.key} scope="col" className="border-b border-border px-3 py-2.5 text-right font-semibold last:pr-5">
                  {c.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.sdiId} className="hover:bg-surface-subtle">
                <th scope="row" className="border-b border-muted py-2.5 pr-3 pl-5 text-left font-semibold">
                  {r.sdiName}
                  {r.self ? <span className="ml-1.5 text-xs font-normal text-muted-foreground">(you)</span> : null}
                </th>
                {cols.map((c) => (
                  <td key={c.key} className={cn("border-b border-muted px-3 py-2.5 text-right tabular last:pr-5", r[c.key] && c.key === "inactive" ? "font-bold text-destructive" : r[c.key] ? "font-semibold" : "text-muted-foreground")}>
                    {r[c.key]}
                  </td>
                ))}
              </tr>
            ))}
            <tr className="bg-surface-subtle">
              <th scope="row" className="py-2.5 pr-3 pl-5 text-left font-semibold">
                Team total
              </th>
              {cols.map((c) => (
                <td key={c.key} className="px-3 py-2.5 text-right font-semibold tabular last:pr-5">
                  {sum(c.key) ? (
                    <Link href={withParams("/interaction-requests", {}, { tab: c.tab })} className="text-primary hover:text-accent-strong">
                      {sum(c.key)}
                    </Link>
                  ) : (
                    0
                  )}
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
    </SectionCard>
  );
}

const FIELD = "h-10 rounded-lg border border-input bg-card px-3 text-sm text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none";
const PICKED = "border-primary/60 text-primary";

async function RequestStudent({ user }: { user: SessionUser }) {
  if (user.viewedBy) return <p className="text-sm text-muted-foreground">Read-only while viewing as {user.name}: requests can&apos;t be raised.</p>;
  let options: Awaited<ReturnType<typeof staffRaiseOptions>>;
  try {
    options = await staffRaiseOptions(user);
  } catch (error) {
    return <LoadFailed user={user} error={error} what="your students" />;
  }
  if (!options) return <p className="text-sm text-muted-foreground">Requesting a student needs a database update (migration 20261213000001). Ask an admin to apply it.</p>;
  return <StaffRaise options={options} />;
}

async function Cooldowns({ user }: { user: SessionUser }) {
  let loaded: [Awaited<ReturnType<typeof cooldownList>>, Awaited<ReturnType<typeof exceptionList>>];
  try {
    loaded = await Promise.all([cooldownList(user), exceptionList(user)]);
  } catch (error) {
    return <LoadFailed user={user} error={error} what="cooldowns" />;
  }
  return <CooldownsPanel rows={loaded[0]} exceptions={loaded[1]} readOnly={!!user.viewedBy} />;
}

async function Slots({ user }: { user: SessionUser }) {
  let loaded: [Awaited<ReturnType<typeof listSlots>>, { id: string; name: string }[]];
  try {
    loaded = await Promise.all([listSlots(user), user.viewedBy ? Promise.resolve([]) : slotHosts(user)]);
  } catch (error) {
    return <LoadFailed user={user} error={error} what="slots" />;
  }
  return <SlotsPanel slots={loaded[0]} hosts={loaded[1]} today={todayIst()} me={user.id} />;
}

async function AdminTable({ user, params, keepAll }: { user: SessionUser; params: SearchParamsRecord; keepAll?: boolean }) {
  const f: AdminFilter = {
    sdi: one(params.sdi),
    senior: one(params.senior),
    from: one(params.from),
    to: one(params.to),
    status: one(params.status),
    outcome: one(params.outcome),
    approval: one(params.approval),
    hasResponse: one(params.response) === "yes" || one(params.response) === "no" ? (one(params.response) as "yes" | "no") : undefined,
    hasFeedback: one(params.feedback) === "yes" || one(params.feedback) === "no" ? (one(params.feedback) as "yes" | "no") : undefined,
    level: one(params.level),
    topic: one(params.topic),
    raised: one(params.raised) === "staff" || one(params.raised) === "student" ? one(params.raised) : undefined,
    q: one(params.q),
    page: Number(one(params.page)) || 1,
  };
  let result: Awaited<ReturnType<typeof adminList>>;
  let choices: Awaited<ReturnType<typeof staffChoices>>;
  try {
    [result, choices] = await Promise.all([adminList(user, f), staffChoices()]);
  } catch (error) {
    return <LoadFailed user={user} error={error} what="the requests" />;
  }
  const filtered = Object.entries(f).some(([k, v]) => k !== "page" && v);
  const values: Record<string, string> = {
    q: f.q?.trim() ?? "",
    sdi: f.sdi ?? "",
    senior: f.senior ?? "",
    status: f.status ?? "",
    outcome: f.outcome ?? "",
    approval: f.approval ?? "",
    response: f.hasResponse ?? "",
    feedback: f.hasFeedback ?? "",
    level: f.level ?? "",
    topic: f.topic?.trim() ?? "",
    raised: f.raised ?? "",
    from: f.from ?? "",
    to: f.to ?? "",
  };
  // Every filter's choices, so the applied-filter chips can show the same words as the menus.
  const OPTIONS: Record<string, { value: string; label: string }[]> = {
    sdi: choices.pocs.map((p) => ({ value: p.id, label: p.name })),
    senior: [{ value: "none", label: "No Senior SDI" }, ...choices.seniors.map((p) => ({ value: p.id, label: p.name }))],
    status: [...REQUEST_STATUSES.map((s) => ({ value: s, label: STATUS_LABEL[s] })), { value: "slot_passed", label: "Slot passed, not started" }],
    outcome: [{ value: "taken", label: "Taken" }, { value: "not_taken", label: "Not taken" }, { value: "none", label: "None yet" }],
    approval: [{ value: "pending", label: "Pending" }, { value: "approved", label: "Approved" }, { value: "rejected", label: "Rejected" }],
    response: [{ value: "yes", label: "Has a response" }, { value: "no", label: "No response yet" }],
    feedback: [{ value: "yes", label: "Has feedback" }, { value: "no", label: "No feedback" }],
    level: Array.from({ length: 8 }, (_, n) => ({ value: String(n), label: `Level ${n}` })),
    raised: [{ value: "staff", label: "An SDI (for the student)" }, { value: "student", label: "The student" }],
  };
  const NAMES: Record<string, string> = {
    q: "Search",
    sdi: "POC",
    senior: "Senior SDI",
    status: "Status",
    outcome: "SDI outcome",
    approval: "Approval",
    response: "Staff response",
    feedback: "Feedback",
    level: "Level",
    topic: "Topic",
    raised: "Raised by",
    from: "From",
    to: "To",
  };
  const when = (v: string) => (v.includes("T") ? v.replace("T", ", ") : v);
  // These take several values at once (comma-separated in the URL): any of them matches.
  const MULTI = new Set(["sdi", "senior", "status", "outcome", "approval", "level"]);
  // Applied filters: one chip per picked value, each with a link that removes just that value
  // (search stays in the box, not a chip).
  const applied = Object.entries(values)
    .filter(([k, v]) => v && k !== "q")
    .flatMap(([k, v]) =>
      (MULTI.has(k) ? v.split(",").filter(Boolean) : [v]).map((one) => {
        const label = OPTIONS[k]?.find((o) => o.value === one)?.label;
        const rest = v.split(",").filter((x) => x && x !== one).join(",");
        return {
          key: `${k}:${one}`,
          // "Level 1" already says what it is; the rest read "Status: Completed", "From: 2026-11-01, 09:00".
          text: k === "level" ? (label ?? `Level ${one}`) : `${NAMES[k]}: ${k === "from" || k === "to" ? when(one) : (label ?? one)}`,
          href: withParams("/interaction-requests", params, { [k]: MULTI.has(k) && rest ? rest : null }),
        };
      }),
    );
  const select = (name: string, label: string, width = "w-full") => (
    <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
      {label}
      {MULTI.has(name) ? (
        <MultiDropdown name={name} defaultValue={values[name]} options={OPTIONS[name]} searchPlaceholder={`Search ${label.toLowerCase()}…`} className={cn(width, values[name] && PICKED)} />
      ) : (
        <Dropdown name={name} defaultValue={values[name]} options={[{ value: "", label: "Any" }, ...OPTIONS[name]]} className={cn(width, values[name] && PICKED)} />
      )}
    </label>
  );
  const group = (title: string, children: React.ReactNode) => (
    <fieldset className="flex min-w-0 flex-col gap-2.5">
      <legend className="mb-1 text-[11px] font-bold tracking-wide text-muted-foreground uppercase">{title}</legend>
      {children}
    </fieldset>
  );
  return (
    <SectionCard bodyClassName="px-0 pb-0">
      <div className="flex flex-col gap-3 px-5 pt-5 pb-4">
        {/* Search always in view; every other filter in a panel behind "Filters" (applies as you pick). */}
        <SyncedLiveForm className="flex flex-col gap-3" aria-label="Filter requests" values={values}>
          <input type="hidden" name="tab" value="all" />
          {keepAll ? <input type="hidden" name="scope" value="all" /> : null}
          <FilterPanel
            count={applied.length}
            bar={
              <input
                type="search"
                name="q"
                defaultValue={values.q}
                aria-label="Search by student name or NIAT ID"
                placeholder="Search student name or NIAT ID"
                className={cn(FIELD, "w-full max-w-80")}
              />
            }
            after={
              filtered ? (
                <Link href={withParams("/interaction-requests", {}, { tab: "all", ...(keepAll ? { scope: "all" } : {}) })} scroll={false} className="text-[13px] font-semibold text-primary hover:text-accent-strong">
                  Clear all
                </Link>
              ) : null
            }
          >
            <div className="grid gap-5 rounded-xl border border-border bg-surface-subtle p-4 sm:grid-cols-2 xl:grid-cols-4">
              {group("Who", (
                <>
                  {select("sdi", "POC (SDI)")}
                  {select("senior", "Senior SDI")}
                  {select("raised", "Raised by")}
                </>
              ))}
              {group("Status", (
                <>
                  {select("status", "Status")}
                  {select("outcome", "SDI outcome")}
                  {select("approval", "Approval")}
                  {select("response", "Staff response")}
                  {select("feedback", "Feedback")}
                </>
              ))}
              {group("Topic", (
                <>
                  {select("level", "Level")}
                  <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
                    Module / topic
                    <input type="search" name="topic" defaultValue={values.topic} placeholder="e.g. Arrays" className={cn(FIELD, "w-full", values.topic && PICKED)} />
                  </label>
                </>
              ))}
              {group("Raised between (IST)", (
                <>
                  <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
                    From
                    <input type="datetime-local" name="from" defaultValue={values.from} className={cn(FIELD, "w-full", values.from && PICKED)} />
                  </label>
                  <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
                    To
                    <input type="datetime-local" name="to" defaultValue={values.to} className={cn(FIELD, "w-full", values.to && PICKED)} />
                  </label>
                </>
              ))}
            </div>
          </FilterPanel>
        </SyncedLiveForm>
        {applied.length ? (
          <ul aria-label="Applied filters" className="flex flex-wrap gap-1.5">
            {applied.map((a) => (
              <li key={a.key}>
                <Link
                  href={a.href}
                  scroll={false}
                  aria-label={`Remove filter ${a.text}`}
                  className="inline-flex h-8 items-center gap-1.5 rounded-full border border-primary/40 bg-primary/10 pr-2 pl-3 text-[13px] font-medium hover:border-primary"
                >
                  {a.text}
                  <X aria-hidden="true" className="size-3.5" />
                </Link>
              </li>
            ))}
          </ul>
        ) : null}
        <p className="text-xs text-muted-foreground" aria-live="polite">
          {result.total} request{result.total === 1 ? "" : "s"}
          {result.pageCount > 1 ? ` · page ${result.page} of ${result.pageCount}` : ""} · raised times are IST
        </p>
      </div>
      {result.rows.length ? (
        <div className="overflow-x-auto border-t border-border">
          <table className="w-full min-w-[1100px] border-collapse text-[13px]">
            <caption className="sr-only">Interaction requests</caption>
            <thead>
              <tr className="bg-surface-subtle text-left text-xs text-muted-foreground">
                {["Raised", "Student", "Level · topics", "POC (SDI)", "Senior SDI", "Slot", "Status", "SDI outcome", "Approval", ""].map((h, i) => (
                  <th key={i} scope="col" className="border-b border-border px-3 py-2.5 font-semibold first:pl-5 last:pr-5">
                    {h || <span className="sr-only">Open</span>}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {result.rows.map((r) => (
                <tr key={r.id} className="hover:bg-surface-subtle">
                  <td className="border-b border-muted py-2.5 pr-3 pl-5 whitespace-nowrap">
                    {at(r.requestedAt)}
                    <div className="mt-1 text-xs text-muted-foreground">
                      {r.raisedBy ? <StatusPill tone="accent">By SDI {r.raisedBy}</StatusPill> : "By the student"}
                    </div>
                  </td>
                  <td className="border-b border-muted px-3 py-2.5">
                    <span className="font-semibold">{r.studentName}</span>
                    <div className="text-xs text-muted-foreground tabular">{r.niatId}</div>
                  </td>
                  <td className="max-w-72 border-b border-muted px-3 py-2.5">
                    <span className="font-semibold">Level {r.level ?? "—"}</span>
                    <div className="text-xs text-muted-foreground">{r.topics.map(topicLabel).join(", ")}</div>
                  </td>
                  <td className="border-b border-muted px-3 py-2.5 whitespace-nowrap">{r.sdiName}</td>
                  <td className="border-b border-muted px-3 py-2.5 whitespace-nowrap">{r.seniorName ?? <span className="text-muted-foreground">None</span>}</td>
                  <td className="border-b border-muted px-3 py-2.5 whitespace-nowrap">{r.slot ? slotLabel(r.slot) : <span className="text-muted-foreground">Open queue</span>}</td>
                  <td className="border-b border-muted px-3 py-2.5">
                    <span className="flex flex-wrap gap-1">
                      <RequestStatusPill status={r.status} />
                      {r.slotPassed ? <StatusPill tone="danger">Slot passed</StatusPill> : null}
                    </span>
                  </td>
                  <td className="max-w-56 border-b border-muted px-3 py-2.5">
                    {r.outcome ? (
                      <>
                        <span className="font-semibold">{r.outcome === "taken" ? "Taken" : r.notTakenKind === "no_show" ? "No-show" : "Not taken"}</span>
                        {r.reason ? <div className="line-clamp-2 text-xs text-muted-foreground">{r.reason}</div> : null}
                      </>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </td>
                  <td className="border-b border-muted px-3 py-2.5 whitespace-nowrap">
                    {r.approval ? <StatusPill tone={r.approval === "approved" ? "accent" : r.approval === "rejected" ? "danger" : "warning"}>{r.approval === "pending" ? "Pending" : r.approval === "approved" ? "Approved" : "Rejected"}</StatusPill> : <span className="text-muted-foreground">—</span>}
                    {r.hasFeedback ? <div className="mt-1 text-xs text-muted-foreground">Feedback sent</div> : null}
                  </td>
                  <td className="border-b border-muted py-2 pr-5 pl-3 text-right">
                    <OpenRequestButton id={r.id} label={`Open ${r.studentName}'s request`} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="border-t border-border p-5">
          <EmptyState title={filtered ? "No requests match these filters" : "No requests yet"} description={filtered ? "Clear a filter or widen the dates." : "Requests appear here as students raise them."} />
        </div>
      )}
      {result.pageCount > 1 ? (
        <nav aria-label="Pages" className="flex items-center justify-between border-t border-border px-5 py-3 text-[13px]">
          {result.page > 1 ? (
            <Link href={withParams("/interaction-requests", params, { page: result.page - 1 })} className="font-semibold text-primary">
              ← Previous
            </Link>
          ) : (
            <span />
          )}
          {result.page < result.pageCount ? (
            <Link href={withParams("/interaction-requests", params, { page: result.page + 1 })} className="font-semibold text-primary">
              Next →
            </Link>
          ) : null}
        </nav>
      ) : null}
    </SectionCard>
  );
}

export default function InteractionRequestsPage({ searchParams }: PageProps<"/interaction-requests">) {
  return (
    <Suspense fallback={<Skeleton className="h-[560px] rounded-xl" />}>
      <Content searchParams={searchParams} />
    </Suspense>
  );
}
