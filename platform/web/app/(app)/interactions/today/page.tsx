import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { requireAccess } from "@/common/auth/guard";
import { todayIst } from "@/common/lib/dates";
import { withParams } from "@/common/lib/url";

export const metadata = { title: "Interaction Analysis" };

/**
 * Today's interactions is now part of Interaction Analysis (/interactions): one list with a period dropdown and
 * custom dates. Old links and bookmarks land there with the same dates (today when none) and filters.
 */
async function Forward({ searchParams }: { searchParams: PageProps<"/interactions/today">["searchParams"] }): Promise<React.ReactNode> {
  await connection();
  await requireAccess("/interactions");
  const params = await searchParams;
  const one = (key: string) => (typeof params[key] === "string" && params[key] ? (params[key] as string) : null);
  const today = todayIst();
  const from = one("from") ?? (one("to") ? null : today);
  const to = one("to") ?? (one("from") ? null : today);
  redirect(`${withParams("/interactions", {}, { from, to, q: one("q"), by: one("by"), poc: one("poc") })}#interactions-list`);
}

export default function TodayInteractionsPage({ searchParams }: PageProps<"/interactions/today">) {
  return (
    <Suspense fallback={null}>
      <Forward searchParams={searchParams} />
    </Suspense>
  );
}
