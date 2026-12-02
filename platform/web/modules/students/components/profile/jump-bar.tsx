/*

Author : Rajveer Sharma
Date : 29 Nov 2026
@ Nxtwave

*/

"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@/common/lib/utils";

export const PROFILE_SECTIONS = [
  ["roadmap", "DSA progress"],
  ["activity", "Activity"],
  ["interactions", "Interactions"],
  ["attendance", "DSA attendance"],
  ["tests", "Weekly Tests"],
  ["contests", "Online Coding Contests"],
  ["records", "Records & history"],
  ["timeline", "Activity timeline"],
] as const;

/**
 * The student page's section links. The bar stays pinned at the top while the page scrolls and marks
 * the section being read. On a phone it is one row that scrolls sideways, keeping the marked link in view.
 */
/** The student's own page (My progress): only the sections it has. */
const STUDENT_SECTIONS = [
  ["roadmap", "DSA progress"],
  ["activity", "Activity"],
  ["interactions", "Interactions"],
  ["attendance", "DSA attendance"],
  ["tests", "Weekly Tests"],
  ["contests", "Online Coding Contests"],
] as const;

export function JumpBar({ forStudent = false }: { forStudent?: boolean } = {}) {
  const sections: readonly (readonly [string, string])[] = forStudent ? STUDENT_SECTIONS : PROFILE_SECTIONS;
  const nav = useRef<HTMLElement>(null);
  const [active, setActive] = useState("");
  // Room for the "Viewing as" banner, which is pinned at the very top when an admin views as someone else.
  const [top, setTop] = useState(0);

  useEffect(() => {
    const root = document.documentElement;
    const before = root.style.scrollPaddingTop;
    let frame = 0;
    const measure = () => {
      const banner = document.querySelector<HTMLElement>("#main > .sticky");
      const offset = banner ? banner.offsetHeight : 0;
      setTop(offset);
      // A section link (or a snapshot tile) lands its heading just below the pinned bar, not under it.
      root.style.scrollPaddingTop = `${offset + (nav.current?.offsetHeight ?? 0) + 8}px`;
      return offset;
    };
    const update = () => {
      frame = 0;
      const line = measure() + (nav.current?.offsetHeight ?? 0) + 32;
      const present = sections.map(([id]) => document.getElementById(id)).filter((el): el is HTMLElement => !!el);
      let current = "";
      for (const el of present) if (el.getBoundingClientRect().top <= line) current = el.id;
      // At the very bottom the last short sections can't reach the line: mark the last one on screen.
      if (window.innerHeight + window.scrollY >= root.scrollHeight - 2) {
        const seen = present.filter((el) => el.getBoundingClientRect().top < window.innerHeight);
        if (seen.length) current = seen[seen.length - 1].id;
      }
      setActive(current);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      if (frame) cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      root.style.scrollPaddingTop = before;
    };
  }, [sections]);

  // Keep the marked link visible in the sideways-scrolling row (phones), without moving the page.
  useEffect(() => {
    const bar = nav.current;
    const link = bar?.querySelector<HTMLElement>(`a[href="#${active}"]`);
    if (!bar || !link || bar.scrollWidth <= bar.clientWidth) return;
    const left = link.offsetLeft - bar.offsetLeft;
    if (left < bar.scrollLeft || left + link.offsetWidth > bar.scrollLeft + bar.clientWidth) {
      bar.scrollTo({ left: Math.max(0, left - 16), behavior: "smooth" });
    }
  }, [active]);

  return (
    <nav
      ref={nav}
      aria-label="Sections on this page"
      style={{ top: top + 8 }}
      className="sticky z-30 flex gap-1.5 overflow-x-auto rounded-xl border border-border bg-card/95 p-2 shadow-sm backdrop-blur [scrollbar-width:none] supports-[backdrop-filter]:bg-card/85 [&::-webkit-scrollbar]:hidden"
    >
      {sections.map(([id, label]) => (
        <a
          key={id}
          href={`#${id}`}
          aria-current={active === id ? "location" : undefined}
          className={cn(
            "flex min-h-10 shrink-0 items-center rounded-lg px-3.5 text-[13px] font-semibold whitespace-nowrap transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
            active === id ? "bg-accent text-accent-strong" : "bg-background hover:bg-muted",
          )}
        >
          {label}
        </a>
      ))}
    </nav>
  );
}
