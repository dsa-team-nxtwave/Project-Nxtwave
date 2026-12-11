/*

Author : Rajveer Sharma
Date : 18 Nov 2026
@ Nxtwave

*/

"use client";

import { useActionState, useEffect } from "react";
import { Button } from "@/common/ui/button";
import { changeOwnPassword, type PasswordState } from "@/modules/student/actions";

const MIN_LENGTH = 10; // same as MIN_PASSWORD_LENGTH in common/auth/core/password.ts
const input =
  "h-12 rounded-xl border border-input bg-card px-3 text-[15px] text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none";

/** firstTime: just signed in with the default or an issued password, so the current one isn't asked. */
export function PasswordForm({ firstTime = false }: { firstTime?: boolean }) {
  const [state, action, pending] = useActionState<PasswordState, FormData>(changeOwnPassword, { error: null, done: false });
  // Saved: open the student's page with a full load. An in-app redirect reused the browser's remembered
  // "/me → choose your password" from before and asked for the password a second time.
  useEffect(() => {
    if (state.done) window.location.replace("/me");
  }, [state.done]);
  if (state.done) {
    return (
      <p role="status" className="rounded-lg bg-accent px-3 py-2.5 text-sm font-medium text-accent-strong">
        Password saved. Opening your page…{" "}
        <a href="/me" className="underline">
          Continue
        </a>
      </p>
    );
  }
  return (
    <form action={action} className="flex flex-col gap-4">
      {firstTime ? null : (
        <label className="flex flex-col gap-1.5 text-[13px] font-medium">
          Current password
          <input name="current" type="password" autoComplete="current-password" required className={input} />
        </label>
      )}
      <label className="flex flex-col gap-1.5 text-[13px] font-medium">
        New password
        <input name="next" type="password" autoComplete="new-password" required minLength={MIN_LENGTH} className={input} />
        <span className="text-xs font-normal text-muted-foreground">At least {MIN_LENGTH} characters.</span>
      </label>
      <label className="flex flex-col gap-1.5 text-[13px] font-medium">
        New password again
        <input name="confirm" type="password" autoComplete="new-password" required minLength={MIN_LENGTH} className={input} />
      </label>
      {state.error ? (
        <p role="alert" className="rounded-lg bg-warning-soft px-3 py-2.5 text-sm font-medium text-warning">
          {state.error}
        </p>
      ) : null}
      <Button type="submit" size="lg" className="mt-1 h-12 rounded-xl text-[15px] font-semibold" disabled={pending}>
        {pending ? "Saving…" : "Save password"}
      </Button>
    </form>
  );
}
