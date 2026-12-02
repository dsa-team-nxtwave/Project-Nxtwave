/*

Author : Rajveer Sharma
Date : 18 Nov 2026
@ Nxtwave

*/

import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { expire, TAGS } from "@/common/data/cache";
import { authMode } from "@/common/auth/config";
import { passwordPolicyError, hashPassword } from "@/common/auth/core/password";
import { forgetSessions, platformRole, revokeAllSessions } from "@/common/auth/core/sessions";
import { assignableRoles, isAdminRole, visibleRoles, type Role, type SessionUser } from "@/common/auth/roles";
import { withChange } from "@/common/db/change";
import { getDb } from "@/common/db/pool";
import { ROSTER } from "@/common/sample-data/roster";
import { STAFF } from "@/common/sample-data/staff";
import type { StaffHall } from "@nxtone/interactions-ui/doubts/lib/halls";

/**
 * Staff & roles. Who you see and who you may edit follows the rank rules in common/auth/roles.ts:
 * super admins see and manage everyone; admins see and manage everyone except super admins
 * (they can make and edit admins); senior instructors see instructors, coaches and other
 * seniors, read-only (on "My team", just their own team once they have one). Owners and admins put
 * SDIs on a Senior SDI's team (core.staff.senior_id; common/auth/team.ts). Every change goes through
 * withChange(), so core.change_log records who did it.
 */

export type StaffListRow = {
  id: string;
  name: string;
  email: string;
  instructorCode: string | null;
  active: boolean;
  /** "own": has chosen their own password. "first": hasn't yet, so the default first password works for them. */
  signIn: "own" | "first";
  /** Platform role (what they can open in NxtOne); null = no access. */
  role: Role | null;
  roles: { module: string; role: string }[];
  studentsAssigned: number;
  /** The Senior SDI whose team they're on (SDIs only). */
  seniorId: string | null;
  seniorName: string | null;
  /** The manager (an admin) a Senior SDI reports to (Senior SDIs only). */
  managerId: string | null;
  managerName: string | null;
  /** Whether the person looking may change this row. */
  editable: boolean;
  deactivatedAt: string | null;
  deactivatedBy: string | null;
  /** Their halls from the hall sheet (core.hall_staff): POC halls and halls they support. */
  halls: StaffHall[];
};

/** Everyone's halls (core.hall_staff), by staff id. Empty before the doubt-tickets migration has run. */
async function hallsByStaff(): Promise<Map<string, StaffHall[]>> {
  const out = new Map<string, StaffHall[]>();
  try {
    const { rows } = await getDb().query<StaffHall & { staff_id: string }>(
      `SELECT staff_id::text, college, hall, kind FROM core.hall_staff
       ORDER BY kind, college, NULLIF(regexp_replace(hall, '\\D', '', 'g'), '')::int NULLS LAST, hall`,
    );
    for (const r of rows) out.set(r.staff_id, [...(out.get(r.staff_id) ?? []), { college: r.college, hall: r.hall, kind: r.kind }]);
  } catch (err) {
    // core.hall_staff doesn't exist here yet (or the query failed): no halls shown, and the reason is logged.
    console.error("[staff] couldn't load halls:", (err as Error).message);
  }
  return out;
}

const fromDb = () => authMode() === "database";

function canEdit(viewer: SessionUser, staffId: string, role: Role | null) {
  if (staffId === viewer.id) return false;
  if (role === "owner") return false; // super admins change only in the database
  const allowed = assignableRoles(viewer.role);
  return allowed.length > 0 && (role === null || allowed.includes(role));
}

/** Sample rows from the shared sample staff directory (same people as Messages and the roster). */
function sampleRows(viewer: SessionUser): StaffListRow[] {
  const MODULE_ROLE: Record<Role, { module: string; role: string }[]> = {
    owner: [{ module: "platform", role: "owner" }],
    admin: [{ module: "platform", role: "admin" }, { module: "attendance", role: "admin" }],
    senior_instructor: [{ module: "platform", role: "senior_instructor" }, { module: "logs", role: "senior_instructor" }],
    instructor: [{ module: "platform", role: "instructor" }, { module: "logs", role: "instructor" }, { module: "contest", role: "instructor" }],
    success_coach: [{ module: "platform", role: "success_coach" }],
    viewer: [{ module: "platform", role: "viewer" }],
  };
  const visible = new Set(visibleRoles(viewer.role));
  return STAFF.filter((s) => visible.has(s.role)).map((s, i) => ({
    id: s.id,
    name: s.name,
    email: s.email,
    instructorCode: s.role.includes("instructor") ? `INS${String(i + 1).padStart(3, "0")}` : null,
    active: s.active,
    signIn: "own",
    role: s.role,
    roles: MODULE_ROLE[s.role],
    studentsAssigned: ROSTER.filter((r) => r.instructor === s.name).length,
    seniorId: null,
    seniorName: null,
    managerId: null,
    managerName: null,
    editable: false,
    deactivatedAt: null,
    deactivatedBy: null,
    halls: [],
  }));
}

const STAFF_SQL = `SELECT s.id::text, s.name, lower(s.email::text) AS email, s.instructor_code, s.active AND s.left_on IS NULL AS active,
            s.must_set_password,
            COALESCE((SELECT json_agg(json_build_object('module', r.module, 'role', r.role) ORDER BY r.module)
                      FROM core.staff_roles r WHERE r.staff_id = s.id), '[]') AS roles,
            (SELECT count(*)::int FROM core.student_assignments a
              WHERE a.staff_id = s.id AND a.to_date IS NULL) AS students,
            s.deactivated_at, s.deactivated_by_name, s.senior_id::text, sr.name AS senior_name,
            -- read through to_jsonb so this list keeps working before migration 20261203000001 adds the column
            to_jsonb(s)->>'manager_id' AS manager_id, mg.name AS manager_name
     FROM core.staff s
     LEFT JOIN core.staff sr ON sr.id = s.senior_id
     LEFT JOIN core.staff mg ON mg.id::text = to_jsonb(s)->>'manager_id'
     WHERE s.deleted_at IS NULL
     ORDER BY s.active DESC, s.name`;

type StaffRow = {
  id: string;
  name: string;
  email: string;
  instructor_code: string | null;
  active: boolean;
  must_set_password: boolean;
  roles: { module: string; role: string }[];
  students: number;
  deactivated_at: string | null;
  deactivated_by_name: string | null;
  senior_id: string | null;
  senior_name: string | null;
  manager_id: string | null;
  manager_name: string | null;
};

/** Everyone, shared by all viewers; each viewer's filter is applied afterwards. */
async function cachedStaffRows(): Promise<StaffRow[]> {
  "use cache: remote";
  cacheLife({ stale: 30, revalidate: 60, expire: 900 });
  cacheTag(TAGS.staff, TAGS.roster);
  const { rows } = await getDb().query<StaffRow>(STAFF_SQL);
  return rows;
}

export async function listStaff(viewer: SessionUser): Promise<{ rows: StaffListRow[]; sample: boolean }> {
  if (!fromDb()) return { rows: sampleRows(viewer), sample: true };
  const [rows, halls] = await Promise.all([cachedStaffRows(), hallsByStaff()]);
  const visible = new Set<Role | null>(visibleRoles(viewer.role));
  // People with no platform access are listed for admins (so they can be given a role), not for seniors.
  if (assignableRoles(viewer.role).length) visible.add(null);
  // A Senior SDI with a team sees just their team on My team.
  const team = viewer.role === "senior_instructor" && rows.some((r) => r.senior_id === viewer.id && r.active);
  return {
    sample: false,
    rows: rows
      .filter((r) => !team || r.senior_id === viewer.id)
      .map((r) => {
        const role = platformRole(r.roles);
        return {
          id: r.id,
          name: r.name,
          email: r.email,
          instructorCode: r.instructor_code,
          active: r.active,
          signIn: r.must_set_password ? ("first" as const) : ("own" as const),
          role,
          roles: r.roles,
          studentsAssigned: r.students,
          seniorId: r.senior_id,
          seniorName: r.senior_name,
          managerId: r.manager_id,
          managerName: r.manager_name,
          editable: canEdit(viewer, r.id, role),
          deactivatedAt: r.deactivated_at ? new Date(r.deactivated_at).toISOString() : null,
          deactivatedBy: r.deactivated_by_name,
          halls: halls.get(r.id) ?? [],
        };
      })
      .filter((r) => visible.has(r.role)),
  };
}

type Result = { ok: true; message: string } | { ok: false; error: string };

async function currentRole(staffId: string): Promise<{ name: string; role: Role | null } | null> {
  const { rows } = await getDb().query<{ name: string; roles: { module: string; role: string }[] }>(
    `SELECT s.name, COALESCE((SELECT json_agg(json_build_object('module', r.module, 'role', r.role)) FROM core.staff_roles r WHERE r.staff_id = s.id), '[]') AS roles
     FROM core.staff s WHERE s.id = $1`,
    [staffId],
  );
  return rows[0] ? { name: rows[0].name, role: platformRole(rows[0].roles) } : null;
}

async function checkTarget(viewer: SessionUser, staffId: string) {
  if (!fromDb()) return { error: "Editing staff needs the database." } as const;
  if (!/^\d+$/.test(staffId)) return { error: "Unknown person." } as const;
  if (staffId === viewer.id) return { error: "You can't change your own access. Ask another admin." } as const;
  const target = await currentRole(staffId);
  if (!target) return { error: "Unknown person." } as const;
  if (!canEdit(viewer, staffId, target.role)) return { error: "You don't have permission to change this person." } as const;
  return { target } as const;
}

export async function setStaffRole(viewer: SessionUser, staffId: string, role: Role): Promise<Result> {
  const check = await checkTarget(viewer, staffId);
  if ("error" in check) return { ok: false, error: check.error! };
  if (!assignableRoles(viewer.role).includes(role)) return { ok: false, error: "You can't give that role." };
  if (check.target.role === role) return { ok: true, message: "No change." };
  await withChange(viewer, "ui", null, (db) =>
    db.query(
      `INSERT INTO core.staff_roles (staff_id, module, role) VALUES ($1, 'platform', $2)
       ON CONFLICT (staff_id, module) DO UPDATE SET role = EXCLUDED.role`,
      [staffId, role],
    ),
  );
  forgetSessions(staffId); // the new role applies on their next click
  expire(TAGS.staff);
  return { ok: true, message: `${check.target.name} is now ${role.replace("_", " ")}.` };
}

/**
 * Owners and admins put SDIs on a Senior SDI's team (seniorId), or take them off it (null). Only
 * instructors join teams, and only an active senior instructor leads one.
 */
export async function setStaffSenior(viewer: SessionUser, staffIds: string[], seniorId: string | null): Promise<Result> {
  if (!isAdminRole(viewer.role)) return { ok: false, error: "Only admins and super admins change teams." };
  const check = await checkTargets(viewer, staffIds);
  if ("error" in check) return { ok: false, error: check.error! };
  const notSdi = check.targets.filter((t) => t.role !== "instructor");
  if (notSdi.length) return { ok: false, error: `Only instructors join a team: ${notSdi.map((t) => t.name).slice(0, 3).join(", ")}. Nothing was changed.` };
  let seniorName = "";
  if (seniorId !== null) {
    const senior = /^\d+$/.test(seniorId) ? await currentRole(seniorId) : null;
    if (!senior || senior.role !== "senior_instructor") return { ok: false, error: "Pick a Senior SDI." };
    seniorName = senior.name;
  }
  const n = check.targets.length;
  await withChange(viewer, "ui", n > 1 ? (seniorId ? `moved ${n} people to ${seniorName}'s team` : `took ${n} people off their team`) : null, async (db) => {
    await db.query("UPDATE core.staff SET senior_id = $2 WHERE id = ANY($1::bigint[]) AND senior_id IS DISTINCT FROM $2::bigint", [
      check.targets.map((t) => t.id),
      seniorId,
    ]);
  });
  expire(TAGS.staff);
  const who = n === 1 ? check.targets[0].name : people(n);
  return { ok: true, message: seniorId ? `${who} ${n === 1 ? "is" : "are"} on ${seniorName}'s team.` : `${who} ${n === 1 ? "is" : "are"} off their team.` };
}

/**
 * Owners and admins set the manager (an Admin or Super admin) a Senior SDI reports to, or clear it
 * (null). The manager's Interaction requests then open on their Senior SDIs' teams, and inactive
 * requests are escalated to them (migration 20261203000001).
 */
export async function setStaffManager(viewer: SessionUser, staffIds: string[], managerId: string | null): Promise<Result> {
  if (!isAdminRole(viewer.role)) return { ok: false, error: "Only admins and super admins set managers." };
  const check = await checkTargets(viewer, staffIds);
  if ("error" in check) return { ok: false, error: check.error! };
  const notSenior = check.targets.filter((t) => t.role !== "senior_instructor");
  if (notSenior.length) return { ok: false, error: `Only Senior SDIs report to a manager: ${notSenior.map((t) => t.name).slice(0, 3).join(", ")}. Nothing was changed.` };
  let managerName = "";
  if (managerId !== null) {
    const manager = /^\d+$/.test(managerId) ? await currentRole(managerId) : null;
    if (!manager || !manager.role || !isAdminRole(manager.role)) return { ok: false, error: "Pick an admin as the manager." };
    managerName = manager.name;
  }
  const n = check.targets.length;
  try {
    await withChange(viewer, "ui", n > 1 ? (managerId ? `set ${managerName} as manager of ${n} Senior SDIs` : `cleared the manager of ${n} Senior SDIs`) : null, async (db) => {
      await db.query("UPDATE core.staff SET manager_id = $2 WHERE id = ANY($1::bigint[]) AND manager_id IS DISTINCT FROM $2::bigint", [
        check.targets.map((t) => t.id),
        managerId,
      ]);
    });
  } catch (err) {
    if ((err as { code?: string }).code === "42703") return { ok: false, error: "Managers need the database update first (migration 20261203000001_staff_manager.sql)." };
    throw err;
  }
  expire(TAGS.staff);
  const who = n === 1 ? check.targets[0].name : people(n);
  return { ok: true, message: managerId ? `${who} now ${n === 1 ? "reports" : "report"} to ${managerName}.` : `${who} ${n === 1 ? "has" : "have"} no manager now.` };
}

const ids = (staffIds: string[]) => [...new Set(staffIds.map(String))].filter((id) => /^\d+$/.test(id));
const people = (n: number) => `${n} ${n === 1 ? "person" : "people"}`;

/** Checks each target like a single change; any one failing stops the whole batch. */
async function checkTargets(viewer: SessionUser, staffIds: string[]) {
  const list = ids(staffIds);
  if (!list.length) return { error: "Pick at least one person." } as const;
  if (list.length > 300) return { error: "Up to 300 people at a time." } as const;
  const targets: { id: string; name: string; role: Role | null }[] = [];
  for (const id of list) {
    const check = await checkTarget(viewer, id);
    if ("error" in check) return { error: `${check.error}${list.length > 1 ? " Nothing was changed." : ""}` } as const;
    targets.push({ id, name: check.target.name, role: check.target.role });
  }
  return { targets } as const;
}

/**
 * Admins and super admins deactivate: the people can't sign in from now on, and they move to the
 * super admins' Deactivated list (who did it and when is kept), where only super admins reactivate or delete.
 */
export async function deactivateStaff(viewer: SessionUser, staffIds: string[]): Promise<Result> {
  const check = await checkTargets(viewer, staffIds);
  if ("error" in check) return { ok: false, error: check.error! };
  await withChange(viewer, "ui", check.targets.length > 1 ? `deactivated ${check.targets.length} people` : null, async (db) => {
    for (const t of check.targets) {
      await db.query(
        `UPDATE core.staff SET active = false, deactivated_at = now(), deactivated_by = $2, deactivated_by_name = $3
         WHERE id = $1 AND active`,
        [t.id, /^\d+$/.test(viewer.id) ? viewer.id : null, viewer.name],
      );
      await revokeAllSessions(db, t.id); // signed out everywhere
    }
  });
  expire(TAGS.staff);
  return { ok: true, message: `${check.targets.length === 1 ? check.targets[0].name : people(check.targets.length)} deactivated. Super admins can reactivate or delete from their Deactivated list.` };
}

/**
 * Back to the default first password: their own password stops working, they're signed out
 * everywhere, and at their next sign-in (with the default password) they choose a new one.
 */
export async function resetStaffPassword(viewer: SessionUser, staffIds: string[]): Promise<Result> {
  const check = await checkTargets(viewer, staffIds);
  if ("error" in check) return { ok: false, error: check.error! };
  await withChange(viewer, "ui", check.targets.length > 1 ? `reset ${check.targets.length} passwords` : "reset password", async (db) => {
    for (const t of check.targets) {
      await db.query("UPDATE core.staff SET password_hash = NULL, must_set_password = true WHERE id = $1", [t.id]);
      await revokeAllSessions(db, t.id);
    }
  });
  expire(TAGS.staff);
  return {
    ok: true,
    message: `${check.targets.length === 1 ? check.targets[0].name : people(check.targets.length)} can sign in with the default password and will choose a new one.`,
  };
}

export async function reactivateStaff(viewer: SessionUser, staffIds: string[]): Promise<Result> {
  if (viewer.role !== "owner") return { ok: false, error: "Only super admins reactivate people." };
  const check = await checkTargets(viewer, staffIds);
  if ("error" in check) return { ok: false, error: check.error! };
  await withChange(viewer, "ui", check.targets.length > 1 ? `reactivated ${check.targets.length} people` : null, async (db) => {
    for (const t of check.targets) {
      await db.query("UPDATE core.staff SET active = true, deactivated_at = NULL, deactivated_by = NULL, deactivated_by_name = NULL WHERE id = $1", [t.id]);
    }
  });
  expire(TAGS.staff);
  return { ok: true, message: `${check.targets.length === 1 ? check.targets[0].name : people(check.targets.length)} can sign in again.` };
}

/**
 * Super admins delete deactivated people. The row stays (so the change log and assignment history
 * still name them) but sign-in, roles and the email are removed, and their students are unassigned.
 */
export async function deleteStaff(viewer: SessionUser, staffIds: string[]): Promise<Result> {
  if (viewer.role !== "owner") return { ok: false, error: "Only super admins delete people." };
  const check = await checkTargets(viewer, staffIds);
  if ("error" in check) return { ok: false, error: check.error! };
  const { rows: active } = await getDb().query<{ name: string }>("SELECT name FROM core.staff WHERE id = ANY($1::bigint[]) AND active", [check.targets.map((t) => t.id)]);
  if (active.length) return { ok: false, error: `Deactivate first: ${active.map((r) => r.name).slice(0, 3).join(", ")}${active.length > 3 ? "…" : ""}. Nothing was deleted.` };
  let unassigned = 0;
  await withChange(viewer, "ui", check.targets.length > 1 ? `deleted ${check.targets.length} people` : null, async (db) => {
    for (const t of check.targets) {
      const { rows: current } = await db.query<{ niat_id: string; kind: string }>(
        "SELECT niat_id, kind FROM core.student_assignments WHERE staff_id = $1 AND to_date IS NULL",
        [t.id],
      );
      for (const a of current) {
        await db.query("SELECT core.assign_staff($1, $2, NULL)", [a.niat_id, a.kind]);
        if (a.kind === "instructor") {
          await db.query(
            `UPDATE logs.students SET instructor_id = NULL, instructor_raw = '', instructor_match = 'unmatched', updated_at = now()
             WHERE upper(id) = $1 AND instructor_id IS NOT NULL`,
            [a.niat_id],
          );
        }
        unassigned++;
      }
      await db.query("DELETE FROM core.staff_roles WHERE staff_id = $1", [t.id]);
      await revokeAllSessions(db, t.id);
      await db.query(
        `UPDATE core.staff SET deleted_at = now(), password_hash = NULL, email = 'deleted-' || id || '@deleted.nxtone.invalid'
         WHERE id = $1`,
        [t.id],
      );
    }
  });
  expire(TAGS.staff, TAGS.roster, TAGS.home);
  return {
    ok: true,
    message: `${check.targets.length === 1 ? check.targets[0].name : people(check.targets.length)} deleted${unassigned ? `; ${unassigned} student assignment${unassigned === 1 ? "" : "s"} ended` : ""}.`,
  };
}

export async function addStaff(viewer: SessionUser, input: { name: string; email: string; role: Role; password: string }): Promise<Result> {
  if (!fromDb()) return { ok: false, error: "Adding staff needs the database." };
  if (!assignableRoles(viewer.role).includes(input.role)) return { ok: false, error: "You can't give that role." };
  const name = input.name.trim();
  const email = input.email.trim().toLowerCase();
  if (name.length < 2) return { ok: false, error: "Enter the person's full name." };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, error: "Enter a valid email address." };
  if (input.password) {
    const problem = passwordPolicyError(input.password);
    if (problem) return { ok: false, error: problem };
  }
  const hash = input.password ? await hashPassword(input.password) : null;
  try {
    await withChange(viewer, "ui", null, async (db) => {
      const { rows } = await db.query<{ id: string }>("INSERT INTO core.staff (email, name, password_hash) VALUES ($1, $2, $3) RETURNING id::text", [email, name, hash]);
      await db.query("INSERT INTO core.staff_roles (staff_id, module, role) VALUES ($1, 'platform', $2)", [rows[0].id, input.role]);
    });
  } catch (err) {
    if ((err as { code?: string }).code === "23505") return { ok: false, error: `${email} already has an account.` };
    throw err;
  }
  expire(TAGS.staff);
  return { ok: true, message: `${name} added. They sign in with ${hash ? "the password you set" : "the default first password"} and choose their own.` };
}
