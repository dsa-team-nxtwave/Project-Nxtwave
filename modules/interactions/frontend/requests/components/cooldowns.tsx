/*

Author : Rajveer Sharma
Date : 01 Dec 2026
@ Nxtwave

*/

"use client";

import { Clock, TicketCheck } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { StatusPill } from "@/common/components/chips";
import { EmptyState } from "@/common/components/empty-state";
import { Button } from "@/common/ui/button";
import { Textarea } from "@/common/ui/textarea";
import { grantCooldownAction } from "../actions";
import { COOLDOWN_DAYS } from "../lib/lifecycle";
import type { CooldownRow, ExceptionRow } from "../lib/types";
import { at } from "./format";

/*
 * Cooldown exceptions (Senior SDI: their team's students; admins: everyone). After a completed
 * interaction a student waits COOLDOWN_DAYS before the next request; an exception lets them raise one
 * request sooner. Each exception is used once, and lapses if unused by its end date.
 */

const box = "h-10 rounded-lg border border-input bg-card px-3 text-sm focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none";
const label = "flex flex-col gap-1 text-xs font-medium text-muted-foreground";

function GrantForm({
  niatId,
  pending,
  onGrant,
  onCancel,
}: {
  niatId?: string;
  pending: boolean;
  onGrant: (niat: string, reason: string, days: number, done: () => void) => void;
  onCancel?: () => void;
}) {
  const [niat, setNiat] = useState(niatId ?? "");
  const [reason, setReason] = useState("");
  const [days, setDays] = useState(String(COOLDOWN_DAYS));
  const n = Number(days);
  const ok = niat.trim().length >= 6 && reason.trim().length >= 3 && Number.isInteger(n) && n >= 1 && n <= 30;
  return (
    <form
      className="flex flex-wrap items-end gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (ok)
          onGrant(niat.trim().toUpperCase(), reason, n, () => {
            setReason("");
            if (!niatId) setNiat("");
          });
      }}
    >
      {niatId ? null : (
        <label className={label}>
          NIAT ID
          <input value={niat} onChange={(e) => setNiat(e.target.value)} placeholder="N26H01A0001" className={`${box} w-40 uppercase`} />
        </label>
      )}
      <label className={`${label} min-w-64 flex-1`}>
        Why (the student doesn&apos;t see this)
        <Textarea value={reason} onChange={(e) => setReason(e.target.value)} maxLength={1000} rows={1} placeholder="e.g. Exam next week, needs a revision session" className="min-h-10 text-sm" />
      </label>
      <label className={label}>
        Valid for (days)
        <input type="number" min={1} max={30} value={days} onChange={(e) => setDays(e.target.value)} className={`${box} w-24`} />
      </label>
      <Button type="submit" className="h-10" disabled={pending || !ok}>
        <TicketCheck /> {pending ? "Granting…" : "Grant exception"}
      </Button>
      {onCancel ? (
        <Button type="button" variant="ghost" className="h-10" onClick={onCancel}>
          Cancel
        </Button>
      ) : null}
    </form>
  );
}

const STATE = {
  unused: { label: "Not used yet", tone: "accent" },
  used: { label: "Used", tone: "neutral" },
  expired: { label: "Expired unused", tone: "warning" },
} as const;

export function CooldownsPanel({ rows, exceptions, readOnly }: { rows: CooldownRow[]; exceptions: ExceptionRow[]; readOnly: boolean }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [granting, setGranting] = useState<string | null>(null);
  const grant = (niat: string, reason: string, days: number, done: () => void) =>
    startTransition(async () => {
      const r = await grantCooldownAction(niat, reason, days);
      if (r.ok) {
        toast.success(r.message);
        done();
        setGranting(null);
        router.refresh();
      } else toast.error(r.error);
    });

  return (
    <div className="flex flex-col gap-5">
      <section aria-labelledby="cool-h" className="flex flex-col gap-2.5">
        <h2 id="cool-h" className="text-lg font-semibold">
          In their {COOLDOWN_DAYS}-day gap
        </h2>
        {rows.length ? (
          <ul className="flex flex-col gap-2">
            {rows.map((r) => (
              <li key={r.niatId} className="flex flex-col gap-2 rounded-xl border border-border bg-card px-4 py-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="min-w-0">
                    <b className="font-semibold">{r.name}</b> <span className="text-xs text-muted-foreground tabular">{r.niatId}</span>
                    <span className="block text-xs text-muted-foreground">
                      POC {r.pocName ?? "none"} · completed {at(r.completedAt)}
                    </span>
                  </span>
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                      <Clock aria-hidden="true" className="size-3.5" /> Can raise from {at(r.until)}
                    </span>
                    {r.exception ? (
                      <StatusPill tone="accent">
                        Exception by {r.exception.grantedBy}, until {at(r.exception.validUntil)}
                      </StatusPill>
                    ) : readOnly ? null : (
                      <Button variant="outline" size="sm" aria-expanded={granting === r.niatId} onClick={() => setGranting(granting === r.niatId ? null : r.niatId)}>
                        Grant exception
                      </Button>
                    )}
                  </span>
                </div>
                {granting === r.niatId ? <GrantForm niatId={r.niatId} pending={pending} onGrant={grant} onCancel={() => setGranting(null)} /> : null}
              </li>
            ))}
          </ul>
        ) : (
          <div className="rounded-xl border border-border bg-card p-4">
            <EmptyState icon={Clock} title="Nobody is waiting" description={`Students appear here for ${COOLDOWN_DAYS} days after a completed interaction.`} />
          </div>
        )}
      </section>

      {readOnly ? null : (
        <section aria-labelledby="grant-h" className="flex flex-col gap-2.5 rounded-xl border border-border bg-card p-4">
          <h2 id="grant-h" className="text-sm font-semibold">
            Grant for another student
          </h2>
          <p className="text-xs text-muted-foreground">
            For a student of your team who isn&apos;t listed above, for example before an interaction you know will need a quick follow-up.
          </p>
          <GrantForm pending={pending} onGrant={grant} />
        </section>
      )}

      <section aria-labelledby="ex-h" className="flex flex-col gap-2.5">
        <h2 id="ex-h" className="text-lg font-semibold">
          Exceptions in the last 30 days
        </h2>
        {exceptions.length ? (
          <ul className="flex flex-col gap-2">
            {exceptions.map((e) => (
              <li key={e.id} className="flex flex-col gap-1 rounded-xl border border-border bg-card px-4 py-3 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span>
                    <b className="font-semibold">{e.name}</b> <span className="text-xs text-muted-foreground tabular">{e.niatId}</span>
                  </span>
                  <StatusPill tone={STATE[e.state].tone}>{STATE[e.state].label}</StatusPill>
                </div>
                <p className="text-[13px]">“{e.reason}”</p>
                <p className="text-xs text-muted-foreground">
                  {e.grantedBy} · {at(e.grantedAt)} · valid until {at(e.validUntil)}
                  {e.usedAt ? ` · used ${at(e.usedAt)}` : ""}
                </p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="rounded-xl border border-border bg-card px-4 py-3 text-sm text-muted-foreground">No exceptions granted in the last 30 days.</p>
        )}
      </section>
    </div>
  );
}
