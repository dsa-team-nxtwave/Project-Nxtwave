/*

Author : Rajveer Sharma
Date : 02 Dec 2026
@ Nxtwave

*/

import { redirect } from "next/navigation";

/** Top K is the Titan batch now (2 Dec 2026); old links and bookmarks land on its new address. */
export default async function TopKPage({ searchParams }: PageProps<"/top-k">) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(await searchParams)) if (typeof value === "string") query.set(key, value);
  redirect(query.size ? `/titan-batch?${query}` : "/titan-batch");
}
