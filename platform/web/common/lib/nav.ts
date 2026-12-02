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
  | "doubts";

export type NavItem = {
  href: string;
  label: string;
  icon: NavIcon;
  roles: readonly Role[];
};

export type NavSection = {
  label?: string;
  /** A line above the section (no heading). */
  divider?: boolean;
  items: NavItem[];
};

const EVERYONE: readonly Role[] = ["owner", "admin", "senior_instructor", "instructor", "success_coach"];
/** Everyone, plus stakeholders ("viewer"): the read-only pages they use. */
const ALL_READERS: readonly Role[] = [...EVERYONE, "viewer"];
/** Who can log an interaction for any student by NIAT ID (taken by themselves). */
const LOGGERS: readonly Role[] = ["owner", "admin", "senior_instructor", "instructor"];
/** Admin panel (admins) and Senior SDI panel (senior instructors). */
const PANEL: readonly Role[] = ["owner", "admin", "senior_instructor"];
const ADMINS: readonly Role[] = ["owner", "admin"];
const SUPER_ADMIN: readonly Role[] = ["owner"];
/** Attendance analytics: Owners, admins, success coaches and stakeholders. */
const ATTENDANCE_ANALYTICS: readonly Role[] = ["owner", "admin", "success_coach", "viewer"];

/** Single source for the sidebar and for route access checks. */
export const NAV: NavSection[] = [
  {
    items: [
      { href: "/", label: "Home", icon: "home", roles: ALL_READERS },
      // Senior instructors see every student under Students, and their own here.
      { href: "/my-students", label: "My students", icon: "students", roles: ["senior_instructor"] },
      // Stakeholders open students from the reports (it isn't in their sidebar).
      { href: "/students", label: "Students", icon: "students", roles: ALL_READERS },
      { href: "/attendance", label: "DSA attendance", icon: "attendance", roles: EVERYONE },
      { href: "/interactions", label: "Interactions", icon: "interactions", roles: ALL_READERS },
      // Requests students raise for an interaction; each role sees its own queue (modules/interactions/frontend/requests).
      { href: "/interaction-requests", label: "Interaction requests", icon: "requests", roles: ALL_READERS },
      { href: "/doubts", label: "Doubt tickets", icon: "doubts", roles: LOGGERS },
      { href: "/log-interaction", label: "Log interaction", icon: "logany", roles: LOGGERS },
      { href: "/tests", label: "Weekly tests", icon: "tests", roles: ALL_READERS },
      { href: "/contests", label: "Contests", icon: "contests", roles: ALL_READERS },
      // Everyone sees every Top K student; instructors mark their own, Senior SDIs their team, admins anyone.
      { href: "/top-k", label: "Top K", icon: "topk", roles: ALL_READERS },
    ],
  },
  {
    label: "Admin panel",
    items: [
      { href: "/admin/assignments", label: "Assign POC", icon: "assignments", roles: PANEL },
      { href: "/admin/staff", label: "Staff & roles", icon: "staff", roles: PANEL },
      { href: "/admin/change-log", label: "Change log", icon: "changelog", roles: ADMINS },
      { href: "/admin/student-access", label: "Student access", icon: "studentkey", roles: ADMINS },
      { href: "/admin/curriculum", label: "Question Bank", icon: "curriculum", roles: PANEL },
      // Senior SDIs message their own team.
      { href: "/admin/messages", label: "Messages", icon: "messages", roles: PANEL },
      { href: "/admin/attendance-analytics", label: "DSA attendance analytics", icon: "analytics", roles: ATTENDANCE_ANALYTICS },
      { href: "/analytics", label: "Analytics", icon: "analytics", roles: [...ADMINS, "viewer"] },
    ],
  },
  {
    label: "Super admin",
    items: [{ href: "/superadmin", label: "Super admins", icon: "shield", roles: SUPER_ADMIN }],
  },
];

/** Labels that depend on who is looking. */
function labelFor(item: NavItem, role: Role) {
  if (item.href === "/students" && (role === "instructor" || role === "success_coach")) return "My students";
  if (item.href === "/admin/staff" && role === "senior_instructor") return "My team";
  return item.label;
}

/**
 * Stakeholders ("viewer"): analytics and reports only, in their own order, read-only. Every page here
 * also lets them in through NAV above (the route guard); Messages (/messages) is everyone's inbox.
 */
const STAKEHOLDER_NAV: NavSection[] = [
  {
    items: [
      { href: "/", label: "Home", icon: "home", roles: ["viewer"] },
      { href: "/admin/attendance-analytics", label: "DSA attendance", icon: "attendance", roles: ["viewer"] },
      { href: "/interactions", label: "Interactions", icon: "interactions", roles: ["viewer"] },
      { href: "/contests", label: "Contests", icon: "contests", roles: ["viewer"] },
      { href: "/tests", label: "Weekly tests", icon: "tests", roles: ["viewer"] },
      { href: "/top-k", label: "Top K", icon: "topk", roles: ["viewer"] },
      { href: "/interaction-requests", label: "Interaction requests", icon: "requests", roles: ["viewer"] },
      { href: "/messages", label: "Messages", icon: "messages", roles: ["viewer"] },
    ],
  },
  { divider: true, items: [{ href: "/analytics", label: "Others", icon: "analytics", roles: ["viewer"] }] },
];

export function navForRole(role: Role): NavSection[] {
  if (role === "viewer") return STAKEHOLDER_NAV;
  return NAV.map((section) => ({
    ...section,
    label: section.label === "Admin panel" && role === "senior_instructor" ? "Senior SDI panel" : section.label,
    items: section.items.filter((item) => item.roles.includes(role)).map((item) => ({ ...item, label: labelFor(item, role) })),
  })).filter((section) => section.items.length > 0);
}

/**
 * Pages inside a sidebar section that need narrower access than the section itself. Route guards
 * only; never shown in the sidebar.
 */
const PAGE_RULES: NavItem[] = [
  // DSA attendance › Students: the attendance service lets only Owners and admins list and edit students.
  { href: "/attendance/students", label: "DSA attendance students", icon: "attendance", roles: ADMINS },
  // DSA attendance › Import & export (sheet imports and the export): admins and Senior SDIs.
  { href: "/attendance/data", label: "DSA attendance import & export", icon: "import", roles: PANEL },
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
