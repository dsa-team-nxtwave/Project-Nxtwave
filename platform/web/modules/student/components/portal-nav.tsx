/*

Author : Rajveer Sharma
Date : 01 Dec 2026
@ Nxtwave

*/

"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { CalendarCheck, ChartColumn, CircleHelp, ClipboardList, Code, House, MessageCircle, Ticket, Trophy, type LucideIcon } from "lucide-react";
import { cn } from "@/common/lib/utils";
import type { UpcomingContest } from "@/modules/students/upcoming-contests";

/** The student portal's pages, in menu order (the side panel on large screens, a scrolling row on small ones). */
const PAGES: { href: string; label: string; icon: LucideIcon }[] = [
  { href: "/me", label: "Home", icon: House },
  { href: "/me/progress", label: "DSA Progress", icon: ChartColumn },
  { href: "/me/interactions", label: "Interactions", icon: MessageCircle },
  { href: "/me/requests", label: "Interaction Requests", icon: Ticket },
  { href: "/me/doubts", label: "Doubts", icon: CircleHelp },
  { href: "/me/attendance", label: "DSA Attendance", icon: CalendarCheck },
  { href: "/me/rooms", label: "Code Rooms", icon: Code },
  { href: "/me/tests", label: "Weekly Tests", icon: ClipboardList },
  { href: "/me/contests", label: "Online Coding Contests", icon: Trophy },
];

const isActive = (pathname: string, href: string) => (href === "/me" ? pathname === "/me" : pathname === href || pathname.startsWith(`${href}/`));

/**
 * "side": the links inside the side panel (its SidebarFrame is the nav landmark); labels fold away
 * when the panel is collapsed to an icon rail (sb-hide / sb-center, globals.css).
 * "top": the phone layout, a scrolling row of pills under the top bar.
 */
export function PortalNav({ variant }: { variant: "side" | "top" }) {
  const pathname = usePathname();
  if (variant === "top") {
    return (
      <nav aria-label="Student pages" className="flex gap-1.5 overflow-x-auto px-4 py-2.5 sm:px-6">
        {PAGES.map(({ href, label }) => {
          const on = isActive(pathname, href);
          return (
            <Link
              key={href}
              href={href}
              aria-current={on ? "page" : undefined}
              className={cn(
                "flex min-h-10 shrink-0 items-center rounded-full px-4 text-[13px] font-semibold whitespace-nowrap transition-colors",
                on ? "bg-foreground text-background" : "bg-muted/60 text-muted-foreground hover:bg-muted hover:text-foreground",
              )}
            >
              {label}
            </Link>
          );
        })}
      </nav>
    );
  }
  return (
    <ul className="flex flex-col gap-0.5">
      {PAGES.map(({ href, label, icon: Icon }) => {
        const on = isActive(pathname, href);
        return (
          <li key={href}>
            <Link
              href={href}
              aria-current={on ? "page" : undefined}
              title={label}
              // The same link as the staff sidebar (modules/shell/side-nav.tsx).
              className={cn(
                "sb-center flex min-h-11 items-center gap-2.5 rounded-lg px-3 text-sm font-medium text-sidebar-foreground transition-colors hover:bg-muted hover:text-foreground",
                on && "bg-sidebar-accent font-semibold text-sidebar-accent-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
              )}
            >
              <Icon aria-hidden="true" className="size-[18px] shrink-0" strokeWidth={1.8} />
              <span className="sb-hide truncate">{label}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function left(ms: number) {
  const t = Math.max(0, Math.floor(ms / 60000));
  const d = Math.floor(t / 1440);
  const h = Math.floor((t % 1440) / 60);
  const m = t % 60;
  return d ? `${d}d ${String(h).padStart(2, "0")}h ${String(m).padStart(2, "0")}m` : `${h}h ${String(m).padStart(2, "0")}m`;
}

function split(ms: number) {
  const t = Math.max(0, Math.floor(ms / 1000));
  return { d: Math.floor(t / 86400), h: Math.floor((t % 86400) / 3600), m: Math.floor((t % 3600) / 60), s: t % 60 };
}

const when = (start: number) =>
  new Date(start * 1000).toLocaleString("en-IN", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });

/** One box of the countdown (the same look as the contest cards on Home). */
function Unit({ value, unit }: { value: number | null; unit: string }) {
  return (
    <span className="flex flex-col items-center rounded-lg bg-muted py-1.5">
      <span className="text-[15px] leading-none font-medium tabular">{value === null ? "--" : String(value).padStart(2, "0")}</span>
      <span className="mt-1 text-[9px] font-medium tracking-wide text-muted-foreground uppercase">{unit}</span>
    </span>
  );
}

/**
 * The next LeetCode contest at the bottom of the side panel: its name and time, a countdown in boxes
 * (days, hours, minutes, seconds) like the contest cards on Home, and a link to it on LeetCode. A
 * trophy button with the countdown in its tooltip when the panel is folded to an icon rail.
 */
export function NextContestMini({ contest }: { contest: UpcomingContest | null }) {
  const [now, setNow] = useState<number | null>(null);
  const [flash, setFlash] = useState(false);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, []);
  if (!contest) return null;
  const start = contest.start * 1000;
  const end = start + contest.duration * 1000;
  if (now !== null && now >= end) return null;
  const live = now !== null && now >= start;
  const href = `https://leetcode.com/contest/${contest.slug}/`;
  const time = now === null ? "—" : left(live ? end - now : start - now);
  const t = now === null ? null : split(live ? end - now : start - now);
  // Only "Open" goes to LeetCode; a click anywhere else on the card just flashes it (pointer feedback, nothing opens).
  const flashCard = (e: React.MouseEvent) => {
    if ((e.target as HTMLElement).closest("a")) return;
    setFlash(false);
    window.requestAnimationFrame(() => setFlash(true));
    window.setTimeout(() => setFlash(false), 450);
  };
  return (
    <>
      {/* The flash is pointer feedback only; the card's one action is the "Open" link, which works by keyboard too. */}
      <div
        onClick={flashCard}
        className={cn(
          "sb-hide flex cursor-default flex-col gap-3 rounded-2xl border bg-card p-3.5 transition-[background-color,border-color,box-shadow] duration-300",
          flash ? "border-primary/60 bg-accent/60 ring-2 ring-primary/25" : "border-border",
        )}
      >
        <span className="flex flex-col gap-0.5">
          <span className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-[11px] font-semibold tracking-wide text-accent-strong uppercase">
              {live ? <span aria-hidden="true" className="size-1.5 animate-pulse rounded-full bg-current" /> : <Trophy aria-hidden="true" className="size-3.5" />}
              {live ? "Live now" : "Next contest"}
            </span>
            <a
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`Open ${contest.title} on LeetCode`}
              className="rounded-md px-1.5 py-0.5 text-xs font-semibold text-primary hover:bg-accent hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              Open ↗
            </a>
          </span>
          <span className="truncate text-sm font-medium">{contest.title}</span>
          <span className="text-xs text-muted-foreground tabular">{when(contest.start)}</span>
        </span>
        <span className="grid grid-cols-4 gap-1.5" aria-label={live ? `${time} left` : `Starts in ${time}`}>
          <Unit value={t?.d ?? null} unit="days" />
          <Unit value={t?.h ?? null} unit="hrs" />
          <Unit value={t?.m ?? null} unit="mins" />
          <Unit value={t?.s ?? null} unit="secs" />
        </span>
      </div>
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        title={`${contest.title} · ${live ? `${time} left` : `in ${time}`}`}
        aria-label={`${contest.title}, ${live ? `${time} left` : `starts in ${time}`}`}
        className="sb-only mx-auto flex size-11 items-center justify-center rounded-xl border border-border bg-card text-accent-strong hover:bg-muted"
      >
        <Trophy aria-hidden="true" className="size-[18px]" />
      </a>
    </>
  );
}
