/*

Author : Rajveer Sharma
Date : 15 Nov 2026
@ Nxtwave

*/

import type { SessionUser } from "@/common/auth/roles";
import type { Db } from "@/common/auth/core/db";
import { DUMMY_HASH, hashPassword, isFirstPassword, needsRehash, verifyPassword } from "@/common/auth/core/password";
import { findActiveStaffByEmail } from "@/common/auth/core/sessions";

/** Lock an account (email or NIAT ID) after this many failures inside the window. */
export const MAX_FAILURES = 5;
/**
 * Lock an internet address after this many failures inside the window. Much higher than per account:
 * a whole campus signs in from one shared address, so a few typos must not lock everyone out, while
 * guessing passwords from one machine is still stopped.
 */
export const MAX_IP_FAILURES = 200;
export const FAILURE_WINDOW_MINUTES = 15;

export type LoginResult =
  | { ok: true; user: SessionUser }
  | { ok: false; reason: "invalid" | "locked" };

/** Whether sign-in is locked for this account key or this internet address (recent failures over their limits). */
export async function signInLocked(db: Db, accountKey: string, ip: string | null): Promise<boolean> {
  const ipKey = ip ? `ip:${ip}` : null;
  const { rows } = await db.query<{ key: string; n: number }>(
    `SELECT key, count(*)::int AS n FROM core.login_failures
     WHERE key = ANY($1) AND at > now() - make_interval(mins => $2)
     GROUP BY key`,
    [ipKey ? [accountKey, ipKey] : [accountKey], FAILURE_WINDOW_MINUTES],
  );
  const count = (key: string | null) => rows.find((r) => r.key === key)?.n ?? 0;
  return count(accountKey) >= MAX_FAILURES || (ipKey !== null && count(ipKey) >= MAX_IP_FAILURES);
}

/**
 * After a good sign-in: forget this account's failures, and take as many of this address's recent
 * failures off with them. Someone who mistyped and then got in no longer counts towards the shared
 * address's limit (a class signing in for the first time mistypes a lot), while failures nobody
 * followed with a good sign-in (guessing across accounts) still add up to the lock.
 */
export async function clearFailures(db: Db, accountKey: string, ip: string | null): Promise<void> {
  if (!ip) {
    await db.query("DELETE FROM core.login_failures WHERE key = $1", [accountKey]);
    return;
  }
  await db.query(
    `WITH mine AS (DELETE FROM core.login_failures WHERE key = $1 RETURNING at)
     DELETE FROM core.login_failures WHERE id IN (
       SELECT id FROM core.login_failures
       WHERE key = $2 AND at > now() - make_interval(mins => $3)
       ORDER BY at DESC
       LIMIT (SELECT count(*) FROM mine WHERE at > now() - make_interval(mins => $3))
     )`,
    [accountKey, `ip:${ip}`, FAILURE_WINDOW_MINUTES],
  );
}

/**
 * Email + password sign-in with a per-email lockout (5 failures in 15 minutes, as NxtRank) and a
 * much higher per-IP one (MAX_IP_FAILURES), so people sharing an address don't lock each other out.
 */
export async function passwordLogin(db: Db, email: string, password: string, ip: string | null): Promise<LoginResult> {
  const emailKey = `email:${email.trim().toLowerCase()}`;
  const keys = ip ? [emailKey, `ip:${ip}`] : [emailKey];

  if (await signInLocked(db, emailKey, ip)) return { ok: false, reason: "locked" };

  const found = await findActiveStaffByEmail(db, email);
  const ownPassword = await verifyPassword(password, found?.passwordHash ?? DUMMY_HASH);
  // Until they choose their own password, the shared first password also works (then they must choose one).
  const firstPassword = !!found?.user.mustSetPassword && isFirstPassword(password);
  const valid = !!found && ((ownPassword && !!found.passwordHash) || firstPassword);

  if (!found || !valid) {
    for (const key of keys) await db.query("INSERT INTO core.login_failures (key) VALUES ($1)", [key]);
    return { ok: false, reason: "invalid" };
  }

  await clearFailures(db, emailKey, ip);
  if (ownPassword && found.passwordHash && needsRehash(found.passwordHash)) {
    // Upgrade migrated Interactions / Attendance hashes to the current format.
    await db.query("UPDATE core.staff SET password_hash = $1 WHERE id = $2", [await hashPassword(password), found.user.id]);
  }
  return { ok: true, user: found.user };
}
