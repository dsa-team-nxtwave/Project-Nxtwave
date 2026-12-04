/*

Author : Rajveer Sharma
Date : 17 Nov 2026
@ Nxtwave

*/

"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { cn } from "@/common/lib/utils";

const TABS = [
  { href: "/attendance", label: "Mark Hall" },
  { href: "/attendance/calendar", label: "Calendar" },
  { href: "/attendance/terms", label: "Terms" },
  { href: "/attendance/internships", label: "Internships" },
];

/**
 * showStudents: the Students tab, for Owners and admins only. showData: Import & export, for admins
 * and Senior SDIs. Both as in nav.ts PAGE_RULES.
 */
export function AttendanceTabs({ showStudents = false, showData = false }: { showStudents?: boolean; showData?: boolean }) {
  const pathname = usePathname();
  const tabs = [...TABS, ...(showStudents ? [{ href: "/attendance/students", label: "Students" }] : []), ...(showData ? [{ href: "/attendance/data", label: "Import & Export" }] : [])];
  const navRef = useRef<HTMLElement>(null);

  // On a phone the bar scrolls sideways: bring the current tab into view. Only the bar scrolls, never the page.
  useEffect(() => {
    const nav = navRef.current;
    const current = nav?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!nav || !current) return;
    const navBox = nav.getBoundingClientRect();
    const tabBox = current.getBoundingClientRect();
    if (tabBox.left < navBox.left) nav.scrollLeft -= navBox.left - tabBox.left;
    else if (tabBox.right > navBox.right) nav.scrollLeft += tabBox.right - navBox.right;
  }, [pathname]);

  return (
    <nav
      ref={navRef}
      aria-label="DSA attendance sections"
      // The divider is an inset line inside the scroll box, so the current tab's underline sits on it rather than being clipped.
      className="flex gap-1 overflow-x-auto overflow-y-hidden shadow-[inset_0_-1px_0_var(--color-border)] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
    >
      {tabs.map((tab) => {
        // Students stays highlighted on a student's own page; Mark Hall on Extra Classes (opened from its batch cards).
        const active =
          pathname === tab.href ||
          (tab.href === "/attendance/students" && pathname.startsWith(tab.href + "/")) ||
          (tab.href === "/attendance" && pathname.startsWith("/attendance/extra-classes"));
        return (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex min-h-11 shrink-0 items-center border-b-2 px-3.5 text-sm font-semibold whitespace-nowrap",
              active ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}

export function AttendanceTabsFallback() {
  return <div className="h-11 border-b border-border" aria-hidden="true" />;
}
