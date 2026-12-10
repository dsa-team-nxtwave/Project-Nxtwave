/*

Author : Rajveer Sharma
Date : 14 Nov 2026
@ Nxtwave

*/

import type { Role } from "@/common/auth/roles";

export type NavIcon =
  | "home"
  | "students"
  | "attendance"
  | "interactions"
  | "tests"
  | "contests"
  | "curriculum"
  | "messages"
  | "staff"
  | "analytics"
  | "assignments"
  | "changelog"
  | "shield"
  | "studentkey"
  | "logany"
  | "import"
  | "export"
  | "topk"
  | "requests"
  | "doubts"
  | "extraclass"
  | "status";

export type NavItem = {
  href: string;
  label: string;
  icon: NavIcon;
  roles: readonly Role[];
  /** Links shown under this one in the sidebar (same access as it); each is highlighted on its exact path. */
  children?: { href: string; label: string }[];
  /** Also shown to staff given this page in core.page_access (common/auth/page-access.ts), whatever their role. */
  grant?: string;
};

export type NavSection = {
  label?: string;
  /** A line above the section. */
  divider?: boolean;
  items: NavItem[];
};

const EVERYONE: readonly Role[] = ["owner", "admin", "senior_instructor", "instructor", "success_coach"];
/** Who can log an interaction for any student by NIAT ID (taken by themselves). */
const LOGGERS: readonly Role[] = ["owner", "admin", "senior_instructor", "instructor"];
/** Admin panel (admins) and Senior SDI panel (senior instructors). */
const PANEL: readonly Role[] = ["owner", "admin", "senior_instructor"];
const ADMINS: readonly Role[] = ["owner", "admin"];
const SUPER_ADMIN: readonly Role[] = ["owner"];
/** Student Access (student sign-in): admins, Senior SDIs and SDIs; not success coaches. */
const STUDENT_ACCESS: readonly Role[] = ["owner", "admin", "senior_instructor", "instructor"];
/** Attendance analytics: Owners and success coaches. */
const ATTENDANCE_ANALYTICS: readonly Role[] = ["owner", "admin", "success_coach"];
/** Extra Classes (modules/extra-classes): admins, Senior SDIs and SDIs mark any batch. Opened from DSA Attendance › Mark Hall. */
const EXTRA_CLASSES: readonly Role[] = ["owner", "admin", "senior_instructor", "instructor"];

/** Single source for the sidebar and for route access checks. */
export const NAV: NavSection[] = [
  {
    items: [
      { href: "/", label: "Home", icon: "home", roles: EVERYONE },
      // Senior instructors see every student under Students DSA Evaluation, and their own here.
      { href: "/my-students", label: "My Students", icon: "students", roles: ["senior_instructor"] },
      { href: "/students", label: "Students DSA Evaluation", icon: "students", roles: EVERYONE },
      { href: "/attendance", label: "DSA Attendance Marking", icon: "attendance", roles: EVERYONE },
      // An SDI's (and a Senior SDI's own) students' attendance, with charts.
      { href: "/my-attendance", label: "My Students' Attendance", icon: "analytics", roles: ["senior_instructor", "instructor"] },
      { href: "/interactions", label: "Interaction Analysis", icon: "interactions", roles: EVERYONE },
      // Requests students raise for an interaction; each role sees its own queue (modules/interactions/frontend/requests).
      { href: "/interaction-requests", label: "Interaction Requests", icon: "requests", roles: EVERYONE },
      { href: "/doubts", label: "Doubt Requests", icon: "doubts", roles: LOGGERS },
      { href: "/log-interaction", label: "Log Interaction", icon: "logany", roles: LOGGERS },
      // DSA batches (Titan, Platinum, Diamond): everyone sees every batch; instructors change their own, Senior SDIs their team, admins anyone.
      { href: "/titan-batch", label: "DSA Batches", icon: "topk", roles: EVERYONE },
      // Weekly Tests and Online Coding Contests sit at the bottom of the main menu, for every role.
      { href: "/tests", label: "Weekly Tests", icon: "tests", roles: EVERYONE },
      { href: "/contests", label: "Online Coding Contests", icon: "contests", roles: EVERYONE },
    ],
  },
  {
    label: "Admin Panel",
    items: [
      { href: "/admin/assignments", label: "Assign POC", icon: "assignments", roles: PANEL },
      { href: "/admin/staff", label: "Staff & Roles", icon: "staff", roles: PANEL },
      { href: "/admin/change-log", label: "Change Log", icon: "changelog", roles: ADMINS },
      { href: "/admin/student-access", label: "Student Access", icon: "studentkey", roles: STUDENT_ACCESS },
      { href: "/admin/curriculum", label: "Question Bank", icon: "curriculum", roles: PANEL },
      // Who is Available or Busy in each hall: Super Admins, Senior SDIs, and staff given it (core.page_access).
      { href: "/instructor-status", label: "Instructor Status", icon: "status", roles: ["owner", "senior_instructor"], grant: "instructor_status" },
      // Senior SDIs message their own team.
      { href: "/admin/messages", label: "Messages", icon: "messages", roles: PANEL },
      // Regular classes: hall attendance (the attendance service). Extra classes: Titan / Platinum / Diamond (modules/extra-classes).
      {
        href: "/admin/attendance-analytics",
        label: "DSA Attendance Analytics",
        icon: "analytics",
        roles: ATTENDANCE_ANALYTICS,
        children: [
          { href: "/admin/attendance-analytics", label: "Regular classes" },
          { href: "/admin/attendance-analytics/extra-classes", label: "Extra classes" },
        ],
      },
    ],
  },
  {
    label: "Super Admin",
    items: [{ href: "/superadmin", label: "Super Admins", icon: "shield", roles: SUPER_ADMIN }],
  },
];

/** Labels that depend on who is looking. */
function labelFor(item: NavItem, role: Role) {
  if (item.href === "/students" && (role === "instructor" || role === "success_coach")) return "My Students";
  if (item.href === "/admin/staff" && role === "senior_instructor") return "My Team";
  return item.label;
}

/**
 * Admins and super admins are the stakeholders: their sidebar leads with the analytics and reports,
 * in this order, then their admin tools. Only the order and the grouping differ: each entry is the NAV entry with that href (its roles, its route guard).
 */
const ADMIN_LAYOUT: { label?: string; divider?: boolean; items: { href: string; label?: string }[] }[] = [
  {
    items: [
      { href: "/" },
      { href: "/admin/attendance-analytics", label: "DSA Attendance Analytics" },
      { href: "/interactions" },
      { href: "/titan-batch" },
      { href: "/interaction-requests" },
      { href: "/doubts" },
      { href: "/instructor-status" },
      { href: "/admin/messages" },
      { href: "/tests" },
      { href: "/contests" },
    ],
  },
  {
    label: "Admin Tools",
    items: [
      { href: "/students" },
      // Mark hall (with the Extra Classes batches under it), Calendar, Terms, Internships, Students, Import & export.
      { href: "/attendance" },
      { href: "/log-interaction" },
      { href: "/admin/assignments" },
      { href: "/admin/staff" },
      { href: "/admin/change-log" },
      { href: "/admin/student-access" },
      { href: "/admin/curriculum" },
    ],
  },
  { label: "Super Admin", items: [{ href: "/superadmin" }] },
];

/** On the sidebar for this person: their role allows it, or they were given the page. */
const shows = (item: NavItem, role: Role, grants: readonly string[]) => item.roles.includes(role) || (!!item.grant && grants.includes(item.grant));

function adminNav(role: Role, grants: readonly string[]): NavSection[] {
  const byHref = new Map(NAV.flatMap((section) => section.items).map((item) => [item.href, item]));
  return ADMIN_LAYOUT.map((section) => ({
    label: section.label,
    divider: section.divider,
    items: section.items.flatMap(({ href, label }) => {
      const item = byHref.get(href);
      return item && shows(item, role, grants) ? [{ ...item, label: label ?? item.label }] : [];
    }),
  })).filter((section) => section.items.length > 0);
}

/** `grants`: pages this person was given on top of their role (common/auth/page-access.ts). */
export function navForRole(role: Role, grants: readonly string[] = []): NavSection[] {
  if (role === "owner" || role === "admin") return adminNav(role, grants);
  return NAV.map((section) => ({
    ...section,
    label: section.label === "Admin Panel" ? ({ senior_instructor: "Senior SDI Panel", instructor: "Tools" } as Partial<Record<Role, string>>)[role] ?? section.label : section.label,
    items: section.items.filter((item) => shows(item, role, grants)).map((item) => ({ ...item, label: labelFor(item, role) })),
  })).filter((section) => section.items.length > 0);
}

/**
 * Pages inside a sidebar section that need narrower access than the section itself. Route guards
 * only; never shown in the sidebar.
 */
const PAGE_RULES: NavItem[] = [
  // DSA attendance › Students: the attendance service lets only Owners and admins list and edit students.
  { href: "/attendance/students", label: "DSA Attendance Marking › Students", icon: "attendance", roles: ADMINS },
  // DSA attendance › Import & export (sheet imports and the export): admins and Senior SDIs.
  { href: "/attendance/data", label: "DSA Attendance Marking › Import & Export", icon: "import", roles: PANEL },
  // DSA attendance › Extra Classes (the batch cards under Mark Hall): admins, Senior SDIs and SDIs; not success coaches.
  { href: "/attendance/extra-classes", label: "Extra Classes", icon: "extraclass", roles: EXTRA_CLASSES },
];

/** Longest matching nav entry for a path, used for route guards. */
export function navItemForPath(pathname: string): NavItem | undefined {
  const all = [...NAV.flatMap((section) => section.items), ...PAGE_RULES];
  return all
    .filter((item) => (item.href === "/" ? pathname === "/" : pathname === item.href || pathname.startsWith(item.href + "/")))
    .sort((a, b) => b.href.length - a.href.length)[0];
}

export function canAccess(role: Role, pathname: string): boolean {
  const item = navItemForPath(pathname);
  return item ? item.roles.includes(role) : true;
}
