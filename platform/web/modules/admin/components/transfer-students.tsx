/*

Author : soumya ranjan sahoo
Date : 08 Dec 2026
@ Nxtwave

*/

"use client";

import { ArrowRight, Users } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Dropdown } from "@/common/components/dropdown";
import { Button } from "@/common/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/common/ui/dialog";
import { transferAllStudentsAction, transferPreviewAction } from "@/modules/admin/actions";
import type { PocOwner, StaffOption } from "@/modules/admin/assignments-data";

type Moving = { niatId: string; name: string; where: string };

/**
 * "Transfer all students": every student of one POC (e.g. someone who left) to another, with a reason. Shows
 * exactly who moves before anything is saved; Senior Instructors and Admins get a message about it.
 */
export function TransferStudentsButton({ owners, targets }: { owners: PocOwner[]; targets: StaffOption[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [reason, setReason] = useState("");
  const [students, setStudents] = useState<Moving[] | null>(null);
  const [loading, startLoading] = useTransition();
  const [saving, startSaving] = useTransition();

  const fromOwner = owners.find((o) => o.id === from);
  const toName = targets.find((t) => t.id === to)?.name;
  const ready = !!from && !!to && from !== to && reason.trim().length >= 5 && !!students?.length && !saving;

  function reset() {
    setFrom("");
    setTo("");
    setReason("");
    setStudents(null);
  }

  function pickFrom(id: string) {
    setFrom(id);
    setStudents(null);
    if (!id) return;
    startLoading(async () => {
      const r = await transferPreviewAction(id);
      if (r.ok) setStudents(r.students);
      else toast.error(r.error);
    });
  }

  function submit() {
    if (!ready) return;
    startSaving(async () => {
      const r = await transferAllStudentsAction(from, to, reason);
      if (!r.ok) {
        toast.error(r.error);
        return;
      }
      toast.success(r.message);
      setOpen(false);
      reset();
      router.refresh();
    });
  }

  return (
    <>
      <Button type="button" variant="outline" className="h-10 gap-2 px-4 text-sm font-semibold" onClick={() => setOpen(true)}>
        <Users aria-hidden="true" className="size-4" />
        Transfer all students
      </Button>
      <Dialog
        open={open}
        onOpenChange={(next) => {
          if (saving) return;
          setOpen(next);
          if (!next) reset();
        }}
      >
        <DialogContent className="flex max-h-[90vh] flex-col gap-4 p-6 sm:max-w-xl" showCloseButton={!saving}>
          <DialogHeader>
            <DialogTitle>Transfer students to another POC</DialogTitle>
            <DialogDescription className="text-[13px]">
              Moves every student of one POC (for example, someone who left) to a new POC: their assignment, history and
              open interaction requests. Senior Instructors, Admins and the students&apos; success coaches get a message about it.
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-3 sm:grid-cols-[1fr_auto_1fr] sm:items-end">
            <label className="flex flex-col gap-1 text-[13px] font-medium">
              From (current POC)
              <Dropdown
                value={from}
                onValueChange={pickFrom}
                searchPlaceholder="Search people…"
                options={[
                  { value: "", label: "Pick the current POC…" },
                  ...owners.map((o) => ({ value: o.id, label: `${o.name}${o.active ? "" : " (left)"} · ${o.students} student${o.students === 1 ? "" : "s"}` })),
                ]}
              />
            </label>
            <ArrowRight aria-hidden="true" className="mx-auto mb-3 hidden size-4 text-muted-foreground sm:block" />
            <label className="flex flex-col gap-1 text-[13px] font-medium">
              To (new POC)
              <Dropdown
                value={to}
                onValueChange={setTo}
                searchPlaceholder="Search instructors…"
                options={[{ value: "", label: "Pick the new POC…" }, ...targets.filter((t) => t.id !== from).map((t) => ({ value: t.id, label: t.name }))]}
              />
            </label>
          </div>

          <label className="flex flex-col gap-1 text-[13px] font-medium">
            Reason
            <textarea
              rows={2}
              maxLength={500}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Ravi left the company on 8 Dec"
              className="rounded-lg border border-input bg-card px-3 py-2 text-sm focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
            />
          </label>

          {from ? (
            <div className="flex min-h-0 flex-col gap-1.5">
              <p className="text-[13px]">
                {loading || !students ? (
                  "Loading the students…"
                ) : students.length ? (
                  <>
                    <b>{students.length}</b> student{students.length === 1 ? "" : "s"} will move from <b>{fromOwner?.name}</b>
                    {toName ? (
                      <>
                        {" "}
                        to <b>{toName}</b>
                      </>
                    ) : null}
                    :
                  </>
                ) : (
                  `${fromOwner?.name} has no active students.`
                )}
              </p>
              {students?.length ? (
                <ul className="max-h-48 overflow-y-auto rounded-lg border border-border bg-background px-3 py-2 text-xs">
                  {students.map((s) => (
                    <li key={s.niatId} className="flex justify-between gap-3 py-0.5">
                      <span className="font-medium">
                        {s.name} <span className="text-muted-foreground tabular">({s.niatId})</span>
                      </span>
                      <span className="text-muted-foreground">{s.where}</span>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          ) : null}

          <DialogFooter>
            <Button type="button" variant="outline" disabled={saving} onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="button" disabled={!ready} onClick={submit}>
              {saving ? "Transferring…" : students?.length ? `Transfer ${students.length} student${students.length === 1 ? "" : "s"}` : "Transfer"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
