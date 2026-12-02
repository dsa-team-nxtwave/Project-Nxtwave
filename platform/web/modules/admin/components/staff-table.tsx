/*

Author : Rajveer Sharma
Date : 18 Nov 2026
@ Nxtwave

*/

"use client";

import { useState } from "react";
import { StatusPill } from "@/common/components/chips";
import { useConfirm } from "@/common/components/confirm";
import { Dropdown } from "@/common/components/dropdown";
import { SearchField } from "@/common/components/search-field";
import { searchMatcher } from "@/common/lib/search";
import { canViewAs, ROLE_LABEL, ROLES, type Role } from "@/common/auth/roles";
import { ViewAsButton } from "@/modules/shell/view-as";
import { Button } from "@/common/ui/button";
import { changeRoleAction, deactivateAction, deleteStaffAction, reactivateAction, resetPasswordAction, setManagerAction, setSeniorAction } from "@/modules/admin/actions";
import type { StaffListRow } from "@/modules/admin/staff-data";
import { cn } from "@/common/lib/utils";
import { HALL_KIND_LABEL, hallHalf, type StaffHall } from "@nxtone/interactions-ui/doubts/lib/halls";

const roleName = (r: Role | null) => (r ? ROLE_LABEL[r] : "No access");
const when = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" }) : "—";

/**
 * Staff list with multi-select. Every change opens a confirmation with a preview first.
 * - "active":      role picker, Deactivate (one or selected) for people the viewer may edit
 * - "deactivated": super admins' list; Reactivate or Delete (one or selected)
 * - "readonly":    no controls
 * With `seniors` (owners and admins), a Senior SDI column and team filter; SDIs are moved between
 * teams there, one at a time or the selected ones together.
 */
export function StaffTable({
  rows,
  roles,
  mode = "active",
  viewerRole,
  seniors = [],
  managers = [],
}: {
  rows: StaffListRow[];
  roles: Role[];
  mode?: "active" | "deactivated" | "readonly";
  /** Senior SDIs who lead teams (owners and admins only): shows the Senior SDI column, its filter and team moves. */
  seniors?: { id: string; name: string }[];
  /** Admins and super admins a Senior SDI can report to (owners and admins only): set on Senior SDI rows. */
  managers?: { id: string; name: string }[];
  /** The person looking (database mode only): admins and super admins get "View as" on people ranked below them. */
  viewerRole?: Role;
}) {
  const { ask, dialog } = useConfirm();
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [query, setQuery] = useState("");
  // Role filter: "" everyone, a role, or "none" (no NxtOne role).
  const [roleFilter, setRoleFilter] = useState("");
  // Team filter: "" everyone, a Senior SDI's id (their team), or "none" (SDIs on no team).
  const [teamFilter, setTeamFilter] = useState("");
  // Hall filters (the hall sheet): which half of the day, and POC or Support there. Together: someone
  // with a hall matching both (e.g. supports a hall in the 2nd half).
  const [halfFilter, setHalfFilter] = useState("");
  const [hallRoleFilter, setHallRoleFilter] = useState("");
  const hasHall = (r: StaffListRow) =>
    r.halls.some((h) => (!halfFilter || hallHalf(h.college)?.half === halfFilter) && (!hallRoleFilter || h.kind === hallRoleFilter));
  const anyHalls = rows.some((r) => r.halls.length);
  const showTeams = seniors.length > 0 && mode !== "deactivated";
  const canMove = showTeams && mode === "active";
  const isSdi = (r: StaffListRow) => r.role === "instructor";
  const onTeam = (r: StaffListRow, team: string) => (team === "none" ? isSdi(r) && !r.seniorId : r.seniorId === team);
  const match = searchMatcher(query);
  const shown = rows.filter(
    (r) =>
      match(r.name, r.email, r.instructorCode, roleName(r.role), r.seniorName, r.halls.map((h) => `${h.college} ${h.hall}`).join(" ")) &&
      (!roleFilter || (roleFilter === "none" ? r.role === null : r.role === roleFilter)) &&
      (!teamFilter || onTeam(r, teamFilter)) &&
      (!(halfFilter || hallRoleFilter) || hasHall(r)),
  );
  const teamCount = (team: string) => rows.filter((r) => onTeam(r, team)).length;
  const teamOptions = [
    { value: "", label: "All teams" },
    ...seniors.map((s) => ({ value: s.id, label: `${s.name}'s team (${teamCount(s.id)})` })),
    { value: "none", label: `No Senior SDI (${teamCount("none")})` },
  ];
  const seniorOptions = [{ value: "", label: "No Senior SDI" }, ...seniors.map((s) => ({ value: s.id, label: s.name }))];
  const seniorName = (id: string | null) => seniors.find((s) => s.id === id)?.name ?? "No Senior SDI";
  const isSenior = (r: StaffListRow) => r.role === "senior_instructor";
  const managerOptions = [{ value: "", label: "No manager" }, ...managers.map((m) => ({ value: m.id, label: m.name }))];
  const managerName = (id: string | null) => managers.find((m) => m.id === id)?.name ?? "No manager";
  const setManager = (row: StaffListRow, managerId: string | null) =>
    ask({
      title: `Change ${row.name}'s manager?`,
      changes: [
        { label: "Senior SDI", after: `${row.name} · ${row.email}` },
        { label: "Manager", before: row.managerName ?? "No manager", after: managerName(managerId) },
      ],
      description: managerId
        ? `${managerName(managerId)}'s Interaction requests open on this team, and requests left without action are escalated to them.`
        : "They no longer report to a manager.",
      confirmLabel: "Change manager",
      action: () => setManagerAction([row.id], managerId),
    });
  const roleCount = (role: Role | null) => rows.filter((r) => r.role === role).length;
  const roleOptions = [
    { value: "", label: `All roles (${rows.length})` },
    ...ROLES.filter((role) => roleCount(role) > 0).map((role) => ({ value: role, label: `${ROLE_LABEL[role]} (${roleCount(role)})` })),
    ...(roleCount(null) > 0 ? [{ value: "none", label: `No access (${roleCount(null)})` }] : []),
  ];
  const filtering = !!query.trim() || !!roleFilter || !!teamFilter || !!halfFilter || !!hallRoleFilter;
  // "Select everyone" and bulk actions cover the people shown by the search.
  const selectable = mode !== "readonly" ? shown.filter((r) => r.editable) : [];
  const chosen = selectable.filter((r) => picked.has(r.id));
  const allPicked = selectable.length > 0 && chosen.length === selectable.length;
  const toggle = (id: string) => setPicked((prev) => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    return next;
  });
  const clear = () => setPicked(new Set());

  const deactivate = (list: StaffListRow[]) =>
    ask({
      title: list.length === 1 ? `Deactivate ${list[0].name}?` : `Deactivate ${list.length} people?`,
      description: "They're signed out everywhere and can't sign in. They move to the super admins' Deactivated list, where only a super admin can reactivate or delete them.",
      items: list.map((r) => `${r.name} · ${r.email} · ${roleName(r.role)}`),
      confirmLabel: list.length === 1 ? "Deactivate" : `Deactivate ${list.length}`,
      danger: true,
      action: () => deactivateAction(list.map((r) => r.id)),
      onSuccess: clear,
    });
  const resetPassword = (list: StaffListRow[]) =>
    ask({
      title: list.length === 1 ? `Reset ${list[0].name}'s password?` : `Reset ${list.length} passwords?`,
      description: "Their current password stops working and they're signed out everywhere. They sign in with the default first password and choose a new one.",
      items: list.map((r) => `${r.name} · ${r.email}`),
      confirmLabel: list.length === 1 ? "Reset password" : `Reset ${list.length} passwords`,
      action: () => resetPasswordAction(list.map((r) => r.id)),
      onSuccess: clear,
    });
  const reactivate = (list: StaffListRow[]) =>
    ask({
      title: list.length === 1 ? `Reactivate ${list[0].name}?` : `Reactivate ${list.length} people?`,
      description: "They can sign in again with the role they had.",
      items: list.map((r) => `${r.name} · ${roleName(r.role)}`),
      confirmLabel: list.length === 1 ? "Reactivate" : `Reactivate ${list.length}`,
      action: () => reactivateAction(list.map((r) => r.id)),
      onSuccess: clear,
    });
  const remove = (list: StaffListRow[]) =>
    ask({
      title: list.length === 1 ? `Delete ${list[0].name}?` : `Delete ${list.length} people?`,
      description:
        "This can't be undone. Sign-in, roles and email are removed and their students become unassigned. Their name stays in the change log and history.",
      items: list.map((r) => `${r.name} · ${r.email}${r.studentsAssigned ? ` · ${r.studentsAssigned} students will be unassigned` : ""}`),
      confirmLabel: list.length === 1 ? "Delete permanently" : `Delete ${list.length} permanently`,
      danger: true,
      action: () => deleteStaffAction(list.map((r) => r.id)),
      onSuccess: clear,
    });
  const moveTeam = (list: StaffListRow[], seniorId: string | null) => {
    const sdis = list.filter(isSdi);
    const skipped = list.length - sdis.length;
    if (!sdis.length) return;
    ask({
      title: sdis.length === 1 ? `Move ${sdis[0].name}?` : `Move ${sdis.length} SDIs?`,
      changes:
        sdis.length === 1
          ? [
              { label: "Person", after: `${sdis[0].name} · ${sdis[0].email}` },
              { label: "Senior SDI", before: sdis[0].seniorName ?? "No Senior SDI", after: seniorName(seniorId) },
            ]
          : undefined,
      items: sdis.length > 1 ? sdis.map((r) => `${r.name} · ${r.seniorName ?? "No Senior SDI"} → ${seniorName(seniorId)}`) : undefined,
      description: `${seniorId ? `Their students show on ${seniorName(seniorId)}'s Home, Interactions and Titan batch.` : "They leave their team."}${skipped ? ` ${skipped} selected ${skipped === 1 ? "person isn't an SDI and stays" : "people aren't SDIs and stay"} as they are.` : ""}`,
      confirmLabel: sdis.length === 1 ? "Move" : `Move ${sdis.length}`,
      action: () => setSeniorAction(sdis.map((r) => r.id), seniorId),
      onSuccess: clear,
    });
  };
  const changeRole = (row: StaffListRow, next: Role) =>
    ask({
      title: `Change ${row.name}'s role?`,
      changes: [
        { label: "Person", after: `${row.name} · ${row.email}` },
        { label: "NxtOne role", before: roleName(row.role), after: ROLE_LABEL[next] },
      ],
      description: "It applies the next time they open a page.",
      confirmLabel: "Change role",
      action: () => changeRoleAction(row.id, next),
    });

  return (
    <div className="flex flex-col">
      {rows.length > 6 ? (
        <div className="flex flex-wrap items-center gap-3 border-b border-border px-5 py-3">
          <SearchField label="Search staff" placeholder="Name, email, instructor code or role" value={query} onChange={setQuery} className="w-full max-w-80" />
          <Dropdown aria-label="Filter by role" value={roleFilter} onValueChange={setRoleFilter} options={roleOptions} className="w-full sm:w-56" />
          {showTeams ? (
            <Dropdown aria-label="Filter by team" value={teamFilter} onValueChange={setTeamFilter} options={teamOptions} className="w-full sm:w-64" />
          ) : null}
          {anyHalls ? (
            <>
              <Dropdown
                aria-label="Filter by half"
                value={halfFilter}
                onValueChange={setHalfFilter}
                options={[
                  { value: "", label: "Both halves" },
                  { value: "1st half", label: "1st half (CDU)" },
                  { value: "2nd half", label: "2nd half (BITS)" },
                ]}
                className="w-full sm:w-44"
              />
              <Dropdown
                aria-label="Filter by hall role"
                value={hallRoleFilter}
                onValueChange={setHallRoleFilter}
                options={[
                  { value: "", label: "POC and Support" },
                  { value: "instructor", label: "POC" },
                  { value: "support", label: "Support" },
                ]}
                className="w-full sm:w-44"
              />
            </>
          ) : null}
          {filtering ? <span className="text-[13px] text-muted-foreground">{shown.length} of {rows.length}</span> : null}
        </div>
      ) : null}
      {selectable.length ? (
        <div className="flex min-h-12 flex-wrap items-center gap-3 border-b border-border px-5 py-2 text-[13px]">
          <span className="text-muted-foreground">{chosen.length ? `${chosen.length} selected` : "Select people to act on several at once"}</span>
          {chosen.length ? (
            <>
              {mode === "active" ? (
                <>
                  <Button size="sm" variant="outline" onClick={() => resetPassword(chosen)}>
                    Reset {chosen.length} passwords
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => deactivate(chosen)}>
                    Deactivate {chosen.length}
                  </Button>
                  {canMove && chosen.some(isSdi) ? (
                    <Dropdown
                      aria-label="Move the selected SDIs to a team"
                      value=""
                      onValueChange={(next) => {
                        if (next) moveTeam(chosen, next === "none" ? null : next);
                      }}
                      options={[{ value: "", label: "Move to team…" }, ...seniors.map((s) => ({ value: s.id, label: `${s.name}'s team` })), { value: "none", label: "No Senior SDI" }]}
                      className="h-8 w-48 text-[13px]"
                    />
                  ) : null}
                </>
              ) : (
                <>
                  <Button size="sm" variant="outline" onClick={() => reactivate(chosen)}>
                    Reactivate {chosen.length}
                  </Button>
                  <Button size="sm" className="bg-[#C42B1C] text-white hover:bg-[#A82315]" onClick={() => remove(chosen)}>
                    Delete {chosen.length}
                  </Button>
                </>
              )}
              <button type="button" onClick={clear} className="text-[13px] font-semibold text-primary hover:text-accent-strong">
                Clear
              </button>
            </>
          ) : null}
        </div>
      ) : null}
      <div className="overflow-x-auto">
        <table className={`w-full ${showTeams ? "min-w-[1360px]" : "min-w-[1200px]"} border-collapse text-[13px]`}>
          <caption className="sr-only">Staff and their roles</caption>
          <thead>
            <tr className="bg-surface-subtle text-left text-xs text-muted-foreground">
              {selectable.length ? (
                <th scope="col" className="w-10 border-b border-border py-2.5 pl-5">
                  <input
                    type="checkbox"
                    aria-label="Select everyone"
                    className="size-4 accent-primary"
                    checked={allPicked}
                    onChange={() => setPicked(allPicked ? new Set() : new Set(selectable.map((r) => r.id)))}
                  />
                </th>
              ) : null}
              <th scope="col" className="border-b border-border px-5 py-2.5 font-semibold">Person</th>
              <th scope="col" className="border-b border-border px-3 py-2.5 font-semibold">NxtOne role</th>
              {showTeams ? (
                <th scope="col" className="border-b border-border px-3 py-2.5 font-semibold" title="SDIs: their Senior SDI. Senior SDIs: their manager.">
                  Reports to
                </th>
              ) : null}
              {HALVES.map((h) => (
                <th key={h.half} scope="col" className="border-b border-border px-3 py-2 font-semibold" title={`Halls from the hall sheet: POC (their own hall) or Support. ${h.college}, ${h.time}.`}>
                  <span className="block">{h.half}</span>
                  <span className="block text-[11px] font-normal text-muted-foreground">
                    {h.college} · {h.time}
                  </span>
                </th>
              ))}
              <th scope="col" className="border-b border-border px-3 py-2.5 font-semibold">Students</th>
              {mode === "deactivated" ? (
                <th scope="col" className="border-b border-border px-3 py-2.5 font-semibold">Deactivated by</th>
              ) : (
                <th scope="col" className="border-b border-border px-3 py-2.5 font-semibold">Sign-in</th>
              )}
              <th scope="col" className="border-b border-border px-5 py-2.5 text-right font-semibold">{mode === "readonly" ? "Status" : "Actions"}</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((row) => {
              const editable = mode !== "readonly" && row.editable;
              return (
                <tr key={row.id} className={picked.has(row.id) ? "bg-accent/40" : undefined}>
                  {selectable.length ? (
                    <td className="border-b border-muted py-3 pl-5">
                      {editable ? (
                        <input type="checkbox" aria-label={`Select ${row.name}`} className="size-4 accent-primary" checked={picked.has(row.id)} onChange={() => toggle(row.id)} />
                      ) : null}
                    </td>
                  ) : null}
                  <td className="border-b border-muted px-5 py-3">
                    <div className="font-semibold">{row.name}</div>
                    <div className="text-xs text-muted-foreground">
                      {row.email}
                      {row.instructorCode ? ` · ${row.instructorCode}` : ""}
                    </div>
                  </td>
                  <td className="border-b border-muted px-3 py-3">
                    {editable && mode === "active" && roles.length ? (
                      <Dropdown
                        aria-label={`Role for ${row.name}`}
                        className="h-9 w-44 text-[13px]"
                        value={row.role ?? ""}
                        onValueChange={(next) => {
                          if (next && next !== row.role) changeRole(row, next as Role);
                        }}
                        options={[
                          ...(row.role === null ? [{ value: "", label: "No access" }] : []),
                          ...roles.map((r) => ({ value: r, label: ROLE_LABEL[r] })),
                        ]}
                      />
                    ) : (
                      <span className="font-medium">{roleName(row.role)}</span>
                    )}
                  </td>
                  {showTeams ? (
                    <td className="border-b border-muted px-3 py-3">
                      {canMove && editable && isSdi(row) ? (
                        <Dropdown
                          aria-label={`Senior SDI for ${row.name}`}
                          className="h-9 w-48 text-[13px]"
                          value={row.seniorId ?? ""}
                          onValueChange={(next) => {
                            if (next !== (row.seniorId ?? "")) moveTeam([row], next || null);
                          }}
                          options={seniorOptions}
                        />
                      ) : canMove && editable && isSenior(row) && managers.length ? (
                        <Dropdown
                          aria-label={`Manager of ${row.name}`}
                          className="h-9 w-48 text-[13px]"
                          value={row.managerId ?? ""}
                          onValueChange={(next) => {
                            if (next !== (row.managerId ?? "")) setManager(row, next || null);
                          }}
                          options={managerOptions}
                        />
                      ) : isSenior(row) ? (
                        <span className={row.managerName ? "font-medium" : "text-muted-foreground"}>{row.managerName ? `Manager: ${row.managerName}` : "—"}</span>
                      ) : (
                        <span className={row.seniorName ? "font-medium" : "text-muted-foreground"}>{row.seniorName ?? "—"}</span>
                      )}
                    </td>
                  ) : null}
                  {HALVES.map((h) => (
                    <td key={h.half} className="border-b border-muted px-3 py-3">
                      <HalfHalls halls={row.halls.filter((x) => hallHalf(x.college)?.half === h.half)} />
                    </td>
                  ))}
                  <td className="border-b border-muted px-3 py-3 tabular">{row.studentsAssigned || "—"}</td>
                  {mode === "deactivated" ? (
                    <td className="border-b border-muted px-3 py-3">
                      <div className="font-medium">{row.deactivatedBy ?? "—"}</div>
                      <div className="text-xs text-muted-foreground">{when(row.deactivatedAt)}</div>
                    </td>
                  ) : (
                    <td className="border-b border-muted px-3 py-3">
                      {row.signIn === "first" ? <span className="text-muted-foreground">Not set up yet</span> : "Own password"}
                    </td>
                  )}
                  <td className="border-b border-muted px-5 py-3">
                    <div className="flex items-center justify-end gap-2">
                      {viewerRole && mode !== "deactivated" && row.active && row.role && canViewAs(viewerRole, row.role) ? (
                        <ViewAsButton staffId={row.id} name={row.name} />
                      ) : null}
                      {mode === "readonly" || !editable ? (
                        row.active ? <StatusPill tone="accent">Active</StatusPill> : <StatusPill>Deactivated</StatusPill>
                      ) : mode === "active" ? (
                        <>
                          <Button variant="ghost" size="sm" onClick={() => resetPassword([row])}>
                            Reset password
                          </Button>
                          <Button variant="outline" size="sm" onClick={() => deactivate([row])}>
                            Deactivate
                          </Button>
                        </>
                      ) : (
                        <>
                          <Button variant="outline" size="sm" onClick={() => reactivate([row])}>
                            Reactivate
                          </Button>
                          <Button size="sm" className="bg-[#C42B1C] text-white hover:bg-[#A82315]" onClick={() => remove([row])}>
                            Delete
                          </Button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
            {!shown.length ? (
              <tr>
                <td colSpan={showTeams ? 9 : 8} className="px-5 py-6 text-center text-muted-foreground">
                  {rows.length
                    ? query.trim()
                      ? `Nobody matches “${query.trim()}”${roleFilter || teamFilter || halfFilter || hallRoleFilter ? " with these filters" : ""}.`
                      : "Nobody matches these filters."
                    : mode === "deactivated"
                      ? "Nobody is deactivated."
                      : "Nobody here."}
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
      {dialog}
    </div>
  );
}

/** The two halves of the day on the hall sheet, as table columns. */
const HALVES = [
  { half: "1st half", college: "CDU", time: "9:30–12:30" },
  { half: "2nd half", college: "BITS", time: "13:30–16:30" },
] as const;

/** Someone's halls in one half: the hall, and whether they're its POC or support. POC first. */
function HalfHalls({ halls }: { halls: StaffHall[] }) {
  if (!halls.length) return <span className="text-muted-foreground/60">—</span>;
  const sorted = [...halls].sort((a, b) => (a.kind === b.kind ? 0 : a.kind === "instructor" ? -1 : 1));
  return (
    <ul className="flex flex-col gap-1.5">
      {sorted.map((h) => (
        <li key={`${h.college}|${h.hall}`} className="flex items-center gap-2 whitespace-nowrap">
          <span className="font-medium">{h.hall}</span>
          <span
            className={cn(
              "rounded-md px-1.5 py-px text-[11px] font-semibold",
              h.kind === "instructor" ? "bg-primary/12 text-primary" : "bg-muted text-muted-foreground",
            )}
          >
            {HALL_KIND_LABEL[h.kind]}
          </span>
        </li>
      ))}
    </ul>
  );
}
