/*

Author : Rajveer Sharma
Date : 30 Nov 2026
@ Nxtwave

*/

import { getOptionalSessionUser } from "@/common/auth/session";
import { isAdminRole } from "@/common/auth/roles";
import { listQueue, managedSeniors, pendingApprovalCount, type QueueQuery, type Viewer } from "@nxtone/interactions-ui/requests/data";
import { inbox } from "@/modules/messages/data";

const TABS: QueueQuery["tab"][] = ["upcoming", "ongoing", "fulfilled", "approvals", "team", "closed", "inprogress", "nottaken", "history", "inactive"];

/**
 * One staff queue tab, scoped to the signed-in person (refreshed by the page's shared timer). With
 * ?inbox=1 it also brings the bell's messages, so the page makes one call a minute instead of two.
 */
export async function GET(request: Request) {
  const user = await getOptionalSessionUser();
  if (!user || user.mustSetPassword) return Response.json({ error: "Sign in" }, { status: 401 });
  const url = new URL(request.url);
  const tab = url.searchParams.get("tab") as QueueQuery["tab"];
  if (!TABS.includes(tab)) return Response.json({ error: "Unknown tab" }, { status: 400 });
  // A manager sees their Senior SDIs' teams unless they asked for everyone (same rule as the page).
  const managing = isAdminRole(user.role) && url.searchParams.get("scope") !== "all" ? await managedSeniors(user) : [];
  const viewer: Viewer = managing.length ? { ...user, managerOf: managing.map((m) => m.id) } : user;
  const [items, approvals, messages] = await Promise.all([
    listQueue(viewer, { tab, allClosed: url.searchParams.get("all") === "1" }),
    pendingApprovalCount(viewer),
    url.searchParams.get("inbox") === "1" ? inbox(user) : Promise.resolve(null),
  ]);
  const withInbox = messages ? { inbox: { messages, unread: messages.filter((m) => !m.readAt).length } } : {};
  return Response.json({ items, approvals, ...withInbox }, { headers: { "Cache-Control": "no-store" } });
}
