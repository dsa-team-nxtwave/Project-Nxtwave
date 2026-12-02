/*

Author : Rajveer Sharma
Date : 02 Dec 2026
@ Nxtwave

*/

import "server-only";
import type { SessionUser } from "@/common/auth/roles";
import { openCount } from "@nxtone/interactions-ui/doubts/data";
import { inbox, type InboxItem } from "./data";

/** What the bell needs: the messages, how many are unread, and the open doubt tickets in the person's halls. */
export type BellData = { messages: InboxItem[]; unread: number; doubtsOpen: number };

/**
 * The bell's data, in one place for every call that carries it: the bell's own call, the request
 * queue's refresh, and the doubt pages' refresh (so those pages make one call a minute, not two).
 */
export async function bellData(user: SessionUser): Promise<BellData> {
  const [messages, doubtsOpen] = await Promise.all([inbox(user), openCount(user)]);
  return { messages, unread: messages.filter((m) => !m.readAt).length, doubtsOpen };
}
