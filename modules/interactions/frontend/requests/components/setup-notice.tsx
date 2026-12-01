/*

Author : Rajveer Sharma
Date : 30 Nov 2026
@ Nxtwave

*/

import { DatabaseZap } from "lucide-react";
import { REQUESTS_MIGRATIONS, type RequestsSetup } from "../data";

/**
 * Shown instead of the requests pages when the database isn't ready for them. Admins see exactly
 * what is missing and how to fix it; everyone else is told it isn't set up yet.
 */
export function SetupNotice({ setup, details }: { setup: Exclude<RequestsSetup, { ready: true }>; details: boolean }) {
  return (
    <section role="alert" className="flex gap-3 rounded-xl border border-warning-border bg-warning-soft px-5 py-4 text-sm">
      <DatabaseZap aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-warning" />
      <div className="flex min-w-0 flex-col gap-2">
        <h2 className="font-semibold">Interaction requests aren&apos;t set up in the database yet</h2>
        {!details ? (
          <p>Please check back later, or ask an admin.</p>
        ) : setup.missingTables.length ? (
          <>
            <p>
              The database this app uses is missing {setup.missingTables.length} of its tables: <b>{setup.missingTables.join(", ")}</b>.
            </p>
            <p>
              Fix: run the migrations this database doesn&apos;t have yet, in this order, as its owner (for example in the Supabase SQL editor of the
              project this app connects to):{" "}
              {REQUESTS_MIGRATIONS.map((m, i) => (
                <span key={m}>
                  {i ? " then " : ""}
                  <code className="rounded bg-card px-1 py-0.5 text-xs break-all">{m}</code>
                </span>
              ))}
              . Nothing else in NxtOne is affected meanwhile.
            </p>
          </>
        ) : (
          <>
            <p>
              The tables exist, but the database user this app signs in as (<b>{setup.role}</b>) can&apos;t read and write: <b>{setup.noAccess.join(", ")}</b>.
            </p>
            <p>
              Fix: as the database owner, run{" "}
              <code className="rounded bg-card px-1 py-0.5 text-xs break-all">
                GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA core TO {setup.role}; GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA core TO {setup.role};
              </code>
            </p>
          </>
        )}
      </div>
    </section>
  );
}
