/*

Author : Rajveer Sharma
Date : 30 Nov 2026
@ Nxtwave

*/

import { getOptionalSessionUser } from "@/common/auth/session";
import { listQueue, pendingApprovalCount, type QueueQuery } from "@nxtone/interactions-ui/requests/data";

const TABS: QueueQuery["tab"][] = ["upcoming", "ongoing", "fulfilled", "approvals", "team", "closed", "inprogress", "nottaken", "history", "inactive"];

/** One staff queue tab, scoped to the signed-in person (the queue page polls this every 10 s). */
export async function GET(request: Request) {
  const user = await getOptionalSessionUser();
  if (!user || user.mustSetPassword) return Response.json({ error: "Sign in" }, { status: 401 });
  const url = new URL(request.url);
  const tab = url.searchParams.get("tab") as QueueQuery["tab"];
  if (!TABS.includes(tab)) return Response.json({ error: "Unknown tab" }, { status: 400 });
  const [items, approvals] = await Promise.all([listQueue(user, { tab, allClosed: url.searchParams.get("all") === "1" }), pendingApprovalCount(user)]);
  return Response.json({ items, approvals }, { headers: { "Cache-Control": "no-store" } });
}
