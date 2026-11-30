/*

Author : Rajveer Sharma
Date : 30 Nov 2026
@ Nxtwave

*/

import { getOptionalSessionUser } from "@/common/auth/session";
import { getRequest } from "@nxtone/interactions-ui/requests/data";

/** One request with its history (staff only; outside your scope it is "not found"). */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getOptionalSessionUser();
  if (!user || user.mustSetPassword) return Response.json({ error: "Sign in" }, { status: 401 });
  const detail = await getRequest(user, (await params).id);
  if (!detail) return Response.json({ error: "Not found" }, { status: 404 });
  return Response.json(detail, { headers: { "Cache-Control": "no-store" } });
}
