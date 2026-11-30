/*

Author : Rajveer Sharma
Date : 18 Nov 2026
@ Nxtwave

*/

"use client";

import Link from "next/link";
import { useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { StatusPill } from "@/common/components/chips";
import { useConfirm } from "@/common/components/confirm";
import { Button } from "@/common/ui/button";
import { applyClearanceAction, clearanceAction, issuePasswordsAction, previewClearanceAction, studentAccessAction } from "@/modules/admin/actions";
import type { AccessRow, AccountStatus, ClearanceField, ClearanceImportPreview, Issued } from "@/modules/admin/student-access-data";

const STATUS: Record<AccountStatus, { label: string; tone: "accent" | "warning" | "neutral" }> = {
  none: { label: "No sign-in", tone: "neutral" },
  waiting: { label: "Not signed in yet", tone: "warning" },
  active: { label: "Active", tone: "accent" },
  disabled: { label: "Switched off", tone: "neutral" },
};
const when = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" }) : "—";

/** Passwords are shown once: as a CSV download for many students, or on screen for one. */
function downloadCsv(issued: Issued[]) {
  const quote = (v: string) => `"${v.replace(/"/g, '""')}"`;
  const csv = ["NIAT ID,Name,Temporary password", ...issued.map((i) => [i.niatId, i.name, i.password].map(quote).join(","))].join("\r\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: `nxtone-student-passwords-${new Date().toISOString().slice(0, 10)}.csv` });
  a.click();
  URL.revokeObjectURL(url);
}

function useAccessActions() {
  const { ask, dialog } = useConfirm();
  const [shown, setShown] = useState<Record<string, string>>({});

  const issue = (list: { niatId: string; name: string; status: AccountStatus }[], after?: () => void) => {
    const resets = list.filter((r) => r.status !== "none").length;
    ask({
      title: list.length === 1 ? `${list[0].status === "none" ? "Give sign-in to" : "Reset the password of"} ${list[0].name}?` : `Issue new passwords for ${list.length} students?`,
      description: `${resets ? `${resets} existing password${resets === 1 ? " stops" : "s stop"} working. ` : ""}Students choose their own password the first time they sign in. ${
        list.length === 1 ? "The temporary password is shown once." : "You'll get a CSV to share privately; it isn't saved anywhere."
      }`,
      items: list.map((r) => `${r.name} · ${r.niatId} · ${STATUS[r.status].label}`),
      confirmLabel: list.length === 1 ? (list[0].status === "none" ? "Give sign-in" : "Reset password") : `Issue ${list.length} passwords`,
      action: async () => {
        const result = await issuePasswordsAction(list.map((r) => r.niatId));
        return result.ok
          ? { ok: true as const, message: list.length === 1 ? `New password for ${list[0].name} (shown once).` : `Issued ${result.issued.length} passwords. The CSV has downloaded.`, issued: result.issued }
          : result;
      },
      onSuccess: (result) => {
        if (list.length === 1) setShown((prev) => ({ ...prev, [result.issued[0].niatId]: result.issued[0].password }));
        else downloadCsv(result.issued);
        after?.();
      },
    });
  };

  const setAccess = (list: { niatId: string; name: string }[], active: boolean, after?: () => void) =>
    ask({
      title: list.length === 1 ? `Switch ${active ? "on" : "off"} ${list[0].name}'s sign-in?` : `Switch ${active ? "on" : "off"} sign-in for ${list.length} students?`,
      description: active ? "They can sign in again with their current password." : "They're signed out everywhere and can't sign in until it's switched back on.",
      items: list.map((r) => `${r.name} · ${r.niatId}`),
      confirmLabel: active ? "Switch on" : "Switch off",
      danger: !active,
      action: () => studentAccessAction(list.map((r) => r.niatId), active),
      onSuccess: after,
    });

  return { issue, setAccess, shown, dialog };
}

/** "Give sign-in to everyone in this list who has none" (filtered list, across pages). */
export function BulkIssue({ students, label }: { students: { niatId: string; name: string }[]; label: string }) {
  const { issue, dialog } = useAccessActions();
  return (
    <>
      <Button type="button" disabled={!students.length} onClick={() => issue(students.map((s) => ({ ...s, status: "none" as const })))}>
        {label}
      </Button>
      {dialog}
    </>
  );
}

/** One page of students with multi-select and bulk actions; every action is confirmed with a preview. */
export function StudentAccessTable({ rows }: { rows: AccessRow[] }) {
  const { issue, setAccess, shown, dialog } = useAccessActions();
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const chosen = rows.filter((r) => picked.has(r.niatId));
  const allPicked = rows.length > 0 && chosen.length === rows.length;
  const clear = () => setPicked(new Set());
  const toggle = (id: string) =>
    setPicked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const withAccount = chosen.filter((r) => r.status !== "none");
  const [busy, startFlag] = useTransition();
  // Interaction clearance: no confirmation (nothing is lost and it switches back the same way); a toast says what changed.
  const flag = (list: { niatId: string }[], field: ClearanceField, value: boolean, after?: () => void) =>
    startFlag(async () => {
      const result = await clearanceAction(list.map((r) => r.niatId), field, value);
      if (result.ok) {
        toast.success(result.message);
        after?.();
      } else toast.error(result.error);
    });

  return (
    <div className="flex flex-col">
      <div className="flex min-h-12 flex-wrap items-center gap-3 border-b border-border px-5 py-2 text-[13px]">
        <span className="text-muted-foreground">{chosen.length ? `${chosen.length} selected` : "Select students to act on several at once"}</span>
        {chosen.length ? (
          <>
            <Button size="sm" variant="outline" onClick={() => issue(chosen, clear)}>
              {chosen.every((r) => r.status === "none") ? `Give sign-in to ${chosen.length}` : `Issue passwords for ${chosen.length}`}
            </Button>
            {withAccount.some((r) => r.status === "disabled") ? (
              <Button size="sm" variant="outline" onClick={() => setAccess(withAccount.filter((r) => r.status === "disabled"), true, clear)}>
                Switch on {withAccount.filter((r) => r.status === "disabled").length}
              </Button>
            ) : null}
            {withAccount.some((r) => r.status !== "disabled") ? (
              <Button size="sm" variant="outline" onClick={() => setAccess(withAccount.filter((r) => r.status !== "disabled"), false, clear)}>
                Switch off {withAccount.filter((r) => r.status !== "disabled").length}
              </Button>
            ) : null}
            <span className="mx-1 h-5 w-px bg-border" aria-hidden="true" />
            <Button size="sm" variant="outline" disabled={busy} onClick={() => flag(chosen, "fee_paid", true, clear)}>
              Mark fee paid
            </Button>
            <Button size="sm" variant="outline" disabled={busy} onClick={() => flag(chosen, "approved", true, clear)}>
              Approve for interactions
            </Button>
            <Button size="sm" variant="outline" disabled={busy} onClick={() => flag(chosen, "fee_paid", false, clear)}>
              Fee not paid
            </Button>
            <Button size="sm" variant="outline" disabled={busy} onClick={() => flag(chosen, "approved", false, clear)}>
              Remove approval
            </Button>
            <button type="button" onClick={clear} className="text-[13px] font-semibold text-primary hover:text-accent-strong">
              Clear
            </button>
          </>
        ) : null}
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[1040px] border-collapse text-[13px]">
          <caption className="sr-only">Students and their sign-in</caption>
          <thead>
            <tr className="bg-surface-subtle text-left text-xs text-muted-foreground">
              <th scope="col" className="w-10 border-b border-border py-2.5 pl-5">
                <input type="checkbox" aria-label="Select everyone on this page" className="size-4 accent-primary" checked={allPicked} onChange={() => setPicked(allPicked ? new Set() : new Set(rows.map((r) => r.niatId)))} />
              </th>
              <th scope="col" className="border-b border-border px-5 py-2.5 font-semibold">Student</th>
              <th scope="col" className="border-b border-border px-3 py-2.5 font-semibold">Class</th>
              <th scope="col" className="border-b border-border px-3 py-2.5 font-semibold">Sign-in</th>
              <th scope="col" className="border-b border-border px-3 py-2.5 font-semibold">Last signed in</th>
              <th scope="col" className="border-b border-border px-3 py-2.5 font-semibold">Fee paid</th>
              <th scope="col" className="border-b border-border px-3 py-2.5 font-semibold">Approved</th>
              <th scope="col" className="border-b border-border px-5 py-2.5 text-right font-semibold">Actions</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.niatId} className={picked.has(r.niatId) ? "bg-accent/40" : undefined}>
                <td className="border-b border-muted py-2.5 pl-5">
                  <input type="checkbox" aria-label={`Select ${r.name}`} className="size-4 accent-primary" checked={picked.has(r.niatId)} onChange={() => toggle(r.niatId)} />
                </td>
                <td className="border-b border-muted px-5 py-2.5">
                  <Link href={`/students/${r.niatId}`} className="font-semibold hover:text-primary">
                    {r.name}
                  </Link>
                  <div className="text-xs text-muted-foreground tabular">{r.niatId}</div>
                </td>
                <td className="border-b border-muted px-3 py-2.5 text-sidebar-foreground">
                  {r.college} · {r.section} · {r.hall}
                </td>
                <td className="border-b border-muted px-3 py-2.5">
                  <StatusPill tone={STATUS[r.status].tone}>{STATUS[r.status].label}</StatusPill>
                </td>
                <td className="border-b border-muted px-3 py-2.5 text-sidebar-foreground">{when(r.lastSignIn)}</td>
                <td className="border-b border-muted px-3 py-2.5">
                  <FlagToggle on={r.feePaid} label={`Fee paid for ${r.name}`} disabled={busy} onToggle={() => flag([r], "fee_paid", !r.feePaid)} />
                </td>
                <td className="border-b border-muted px-3 py-2.5">
                  <FlagToggle on={r.approved} label={`${r.name} approved for interactions`} disabled={busy} onToggle={() => flag([r], "approved", !r.approved)} />
                </td>
                <td className="border-b border-muted px-5 py-2.5">
                  <div className="flex flex-wrap items-center justify-end gap-2">
                    {shown[r.niatId] ? (
                      <span className="rounded-md bg-accent px-2 py-1 font-mono text-[13px] font-semibold text-accent-strong select-all" title="Shown once">
                        {shown[r.niatId]}
                      </span>
                    ) : null}
                    <Button variant="outline" size="sm" onClick={() => issue([r])}>
                      {r.status === "none" ? "Give sign-in" : "Reset password"}
                    </Button>
                    {r.status !== "none" ? (
                      <Button variant="outline" size="sm" onClick={() => setAccess([r], r.status === "disabled")}>
                        {r.status === "disabled" ? "Switch on" : "Switch off"}
                      </Button>
                    ) : null}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {dialog}
    </div>
  );
}


/** A Yes / No switch for one clearance flag; the visible word and aria-pressed both carry the state. */
function FlagToggle({ on, label, disabled, onToggle }: { on: boolean; label: string; disabled: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={label}
      disabled={disabled}
      onClick={onToggle}
      title={on ? "Click to switch off" : "Click to switch on"}
      className={`inline-flex min-h-8 min-w-14 items-center justify-center gap-1.5 rounded-full border px-2.5 text-xs font-semibold disabled:opacity-60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none ${
        on ? "border-accent-border bg-accent text-accent-strong" : "border-input bg-card text-muted-foreground hover:bg-muted"
      }`}
    >
      <span aria-hidden="true" className={`size-1.5 rounded-full ${on ? "bg-accent-strong" : "bg-muted-foreground/50"}`} />
      {on ? "Yes" : "No"}
    </button>
  );
}

/**
 * Bulk clearance from a file: NIAT ID, Fee paid, Approved (yes / no; blank = leave as is).
 * Checked first (nothing changes), then applied in one go; every change goes to the change log with the file name.
 */
export function ClearanceImport() {
  const { ask, dialog } = useConfirm();
  const fileRef = useRef<HTMLInputElement>(null);
  const [pending, startTransition] = useTransition();
  const [preview, setPreview] = useState<ClearanceImportPreview | null>(null);
  const yn = (v: boolean) => (v ? "yes" : "no");
  const describe = (r: ClearanceImportPreview["rows"][number]) =>
    [r.feePaid ? `fee paid ${yn(r.feePaid.from)} → ${yn(r.feePaid.to)}` : "", r.approved ? `approved ${yn(r.approved.from)} → ${yn(r.approved.to)}` : ""].filter(Boolean).join(", ");

  function check(form: FormData) {
    startTransition(async () => {
      const result = await previewClearanceAction(form);
      if (result.ok) setPreview(result.preview);
      else toast.error(result.error);
    });
  }
  function apply() {
    if (!preview) return;
    ask({
      title: `Apply ${preview.changes} clearance change${preview.changes === 1 ? "" : "s"} from ${preview.fileName}?`,
      description: `${preview.errors ? `${preview.errors} row${preview.errors === 1 ? "" : "s"} with problems will be skipped. ` : ""}Each change goes to the change log with the file name.`,
      items: preview.rows.filter((r) => !r.error && (r.feePaid || r.approved)).map((r) => `${r.student ?? r.niatId}: ${describe(r)}`),
      confirmLabel: `Apply ${preview.changes}`,
      action: () => applyClearanceAction(preview.id),
      onSuccess: () => {
        setPreview(null);
        if (fileRef.current) fileRef.current.value = "";
      },
    });
  }
  const shown = preview?.rows.filter((r) => r.error || r.feePaid || r.approved) ?? [];
  return (
    <div className="flex flex-col gap-3">
      <form action={check} className="flex flex-wrap items-center gap-3">
        <input
          ref={fileRef}
          type="file"
          name="file"
          aria-label="Clearance file (Excel or CSV)"
          accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
          required
          className="text-sm file:mr-3 file:h-9 file:rounded-lg file:border file:border-input file:bg-card file:px-3 file:text-sm file:font-semibold hover:file:bg-muted"
          onChange={() => setPreview(null)}
        />
        <Button type="submit" variant="outline" disabled={pending}>
          {pending && !preview ? "Checking…" : "Check file"}
        </Button>
      </form>
      <p className="text-xs text-muted-foreground">
        Columns: <b>NIAT ID</b>, and <b>Fee paid</b> and/or <b>Approved</b> (yes / no). Blank cells are left as they are. Nothing changes until you apply.
      </p>
      {preview ? (
        <div className="flex flex-col gap-3 rounded-xl border border-border bg-background p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm">
              <b>{preview.fileName}</b> · {preview.changes} to change · {preview.unchanged} already so ·{" "}
              {preview.errors ? <b className="text-warning">{preview.errors} with problems (skipped)</b> : "no problems"}
            </p>
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => setPreview(null)} disabled={pending}>
                Cancel
              </Button>
              <Button onClick={apply} disabled={pending || preview.changes === 0}>
                {`Apply ${preview.changes} change${preview.changes === 1 ? "" : "s"}`}
              </Button>
            </div>
          </div>
          {shown.length ? (
            <div className="max-h-80 overflow-auto rounded-lg border border-border bg-card">
              <table className="w-full border-collapse text-[13px]">
                <thead className="sticky top-0 bg-surface-subtle text-left text-xs text-muted-foreground">
                  <tr>
                    <th scope="col" className="px-3 py-2">Row</th>
                    <th scope="col" className="px-3 py-2">Student</th>
                    <th scope="col" className="px-3 py-2">Change</th>
                    <th scope="col" className="px-3 py-2">Problem</th>
                  </tr>
                </thead>
                <tbody>
                  {shown.slice(0, 300).map((r) => (
                    <tr key={r.line} className="border-t border-muted">
                      <td className="px-3 py-1.5 tabular text-muted-foreground">{r.line}</td>
                      <td className="px-3 py-1.5">
                        {r.student ?? "—"} <span className="text-xs text-muted-foreground tabular">{r.niatId}</span>
                      </td>
                      <td className="px-3 py-1.5">{describe(r) || "—"}</td>
                      <td className="px-3 py-1.5 text-warning">{r.error ?? ""}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
        </div>
      ) : null}
      {dialog}
    </div>
  );
}
