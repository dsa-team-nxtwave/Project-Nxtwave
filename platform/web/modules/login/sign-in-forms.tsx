/*

Author : Rajveer Sharma
Date : 14 Nov 2026
@ Nxtwave

*/

"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, useActionState } from "react";
import { Button } from "@/common/ui/button";
import { Dropdown } from "@/common/components/dropdown";
import { ROLE_LABEL, ROLES } from "@/common/auth/roles";
import { devSignIn, passwordSignIn, setOwnPassword, type SetPasswordState, type SignInState } from "@/modules/login/actions";

const inputClass =
  "h-12 rounded-xl border border-input bg-card px-3 text-[15px] text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none disabled:opacity-60";

const MIN_LENGTH = 10; // MIN_PASSWORD_LENGTH in common/auth/core/password.ts

/** Carries ?next= (set by proxy.ts) into the form so sign-in returns to the page that was asked for. */
function NextField() {
  const next = useSearchParams().get("next");
  return next ? <input type="hidden" name="next" value={next} /> : null;
}

/**
 * One sign-in for everyone: NIAT ID or work email, and password. The server works out who it is
 * (an email is staff: instructors, coaches, admins; a NIAT ID is a student).
 */
export function PasswordForm({ enabled }: { enabled: boolean }) {
  const [state, action, pending] = useActionState<SignInState, FormData>(passwordSignIn, { error: null, email: "", kind: "student" });
  return (
    <div className="flex flex-col gap-5">
      <form action={action} className="flex flex-col gap-4">
        <Suspense fallback={null}>
          <NextField />
        </Suspense>
        <label className="flex flex-col gap-2 text-sm font-medium">
          NIAT ID or work email
          <input
            name="email"
            type="text"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            required
            placeholder="N24H01A0031 or name@nxtwave.co.in"
            defaultValue={state.email}
            disabled={!enabled}
            className={inputClass}
          />
        </label>
        <label className="flex flex-col gap-2 text-sm font-medium">
          Password
          <input name="password" type="password" autoComplete="current-password" required disabled={!enabled} className={inputClass} />
        </label>
        {state.error ? (
          <p role="alert" className="rounded-lg bg-warning-soft px-3 py-2.5 text-sm font-medium text-warning">
            {state.error}
          </p>
        ) : null}
        <Button type="submit" size="lg" className="mt-1 h-12 rounded-xl text-[15px] font-semibold" disabled={!enabled || pending}>
          {pending ? "Signing in…" : "Sign in"}
        </Button>
      </form>
    </div>
  );
}

/** Staff choose their own password (first sign-in: no current password asked). */
export function SetPasswordForm({ firstTime }: { firstTime: boolean }) {
  const [state, action, pending] = useActionState<SetPasswordState, FormData>(setOwnPassword, { error: null });
  return (
    <form action={action} className="flex flex-col gap-4">
      {firstTime ? null : (
        <label className="flex flex-col gap-1.5 text-[13px] font-medium">
          Current password
          <input name="current" type="password" autoComplete="current-password" required className={inputClass} />
        </label>
      )}
      <label className="flex flex-col gap-1.5 text-[13px] font-medium">
        New password
        <input name="next" type="password" autoComplete="new-password" required minLength={MIN_LENGTH} className={inputClass} />
        <span className="text-xs font-normal text-muted-foreground">At least {MIN_LENGTH} characters, not based on the default password.</span>
      </label>
      <label className="flex flex-col gap-1.5 text-[13px] font-medium">
        New password again
        <input name="confirm" type="password" autoComplete="new-password" required minLength={MIN_LENGTH} className={inputClass} />
      </label>
      {state.error ? (
        <p role="alert" className="rounded-lg bg-warning-soft px-3 py-2.5 text-sm font-medium text-warning">
          {state.error}
        </p>
      ) : null}
      <Button type="submit" size="lg" className="mt-1 h-12 rounded-xl text-[15px] font-semibold" disabled={pending}>
        {pending ? "Saving…" : "Save password and continue"}
      </Button>
    </form>
  );
}

export function DevRolePicker() {
  return (
    <form action={devSignIn} className="flex flex-col gap-3 rounded-xl border border-dashed border-input bg-card p-4">
      <label className="flex flex-col gap-1.5 text-[13px] font-medium">
        Development: sign in as
        <Dropdown name="role" defaultValue="owner" options={ROLES.map((role) => ({ value: role, label: ROLE_LABEL[role] }))} className="h-11 w-full text-[15px]" />
      </label>
      <Button type="submit" size="lg" className="h-11 text-[15px] font-semibold">
        Continue
      </Button>
      <p className="text-xs text-muted-foreground">No database is connected, so this picks a role for reviewing menus.</p>
    </form>
  );
}
