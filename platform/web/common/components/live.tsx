/*

Author : Rajveer Sharma
Date : 02 Dec 2026
@ Nxtwave

*/

"use client";

import { useQueryClient, type QueryKey } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { inboxShared, onLiveTick, shareInbox } from "@/common/lib/live";

/*
 * The pieces that hook pages into the one refresh timer (common/lib/live.ts).
 *   <LiveQueries />  inside a QueryProvider: queries marked `meta: { live: true }` refetch on each tick
 *                    (the bell's, marked `inbox: true` too, skips while a page brings it along)
 *   <LiveRefresh />  a server-rendered page re-renders on each tick (router.refresh)
 *   <SeedQuery />    puts data the server already loaded into a query (the bell, from a page refresh)
 */

export function LiveQueries() {
  const qc = useQueryClient();
  useEffect(
    () =>
      onLiveTick(() => {
        void qc.invalidateQueries({
          predicate: (q) => q.meta?.live === true && !(q.meta?.inbox === true && inboxShared()),
          refetchType: "active",
        });
      }),
    [qc],
  );
  return null;
}

/** Re-renders this server page on each tick. `seedsInbox`: the page also sends the bell's data (<SeedQuery>). */
export function LiveRefresh({ seedsInbox = false }: { seedsInbox?: boolean }) {
  const router = useRouter();
  useEffect(() => {
    const off = onLiveTick(() => router.refresh());
    const release = seedsInbox ? shareInbox() : null;
    return () => {
      off();
      release?.();
    };
  }, [router, seedsInbox]);
  return null;
}

export function SeedQuery({ queryKey, data }: { queryKey: QueryKey; data: unknown }) {
  const qc = useQueryClient();
  const key = JSON.stringify(queryKey);
  useEffect(() => {
    qc.setQueryData(JSON.parse(key) as QueryKey, data);
  }, [qc, key, data]);
  return null;
}
