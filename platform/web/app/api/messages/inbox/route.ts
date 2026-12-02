/*

Author : Rajveer Sharma
Date : 17 Nov 2026
@ Nxtwave

*/

import { getOptionalSessionUser } from "@/common/auth/session";
import { bellData } from "@/modules/messages/bell";

/** The bell's data: the signed-in person's messages, and the open doubt tickets in their halls. Fetching counts as delivery. */
export async function GET() {
  const user = await getOptionalSessionUser();
  if (!user) return Response.json({ error: "Not signed in" }, { status: 401 });
  return Response.json(await bellData(user), { headers: { "cache-control": "private, no-store" } });
}
