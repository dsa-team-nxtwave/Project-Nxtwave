/*

Author : Rajveer Sharma
Date : 14 Nov 2026
@ Nxtwave

*/

"use client";

import { useQuery } from "@tanstack/react-query";
import { ChevronDown } from "lucide-react";
import Link, { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { cn } from "@/common/lib/utils";
import type { NavSection } from "@/common/lib/nav";
import { NavIcon } from "@/modules/shell/nav-icon";
import { inboxKey, messagesApi } from "@/modules/messages/api";

function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(href + "/");
}

/** Shows at once that a click registered, while the next page loads. */
function PendingDot() {
  const { pending } = useLinkStatus();
  return (
    <span
      aria-hidden="true"
      className={cn(
        "sb-hide ml-auto size-1.5 rounded-full bg-primary transition-opacity duration-150",
        pending ? "animate-pulse opacity-100 delay-100" : "opacity-0",
      )}
    />
  );
}

/** A number next to a link (open doubt tickets in your halls); a dot on the icon when the sidebar is folded. */
function Count({ n }: { n: number }) {
  return (
    <>
      <span className="sb-hide ml-auto min-w-5 rounded-full bg-primary px-1.5 text-center text-[11px] leading-5 font-semibold text-primary-foreground tabular-nums">
        {n > 99 ? "99+" : n}
      </span>
      <span aria-hidden="true" className="sb-only absolute top-2 right-2 size-2 rounded-full bg-primary" />
    </>
  );
}

/** Links under a sidebar link (e.g. Analytics › Regular / Extra classes); hidden when the sidebar is folded. */
function SubLinks({ items, pathname }: { items: { href: string; label: string }[]; pathname: string | null }) {
  return (
    <div className="sb-hide ml-5.5 flex flex-col gap-0.5 border-l border-border pl-2">
      {items.map((sub) => {
        const on = pathname === sub.href;
        return (
          <Link
            key={sub.href}
            href={sub.href}
            prefetch={true}
            aria-current={on ? "page" : undefined}
            className={cn(
              "flex min-h-9 items-center rounded-md px-2.5 text-[13px] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground",
              on && "font-semibold text-sidebar-accent-foreground",
            )}
          >
            {sub.label}
          </Link>
        );
      })}
    </div>
  );
}

/**
 * A sidebar link with links under it, as a dropdown: the row opens and closes the list (open while on one of its
 * pages). With the sidebar folded the list can't show, so the icon is the plain link (`folded`) instead.
 */
function NavGroup({ item, active, pathname, folded }: { item: NavSection["items"][number]; active: boolean; pathname: string; folded: React.ReactElement }) {
  const [open, setOpen] = useState(active);
  // Opening one of its pages from elsewhere (a link, the back button) opens the list.
  const [wasActive, setWasActive] = useState(active);
  if (active !== wasActive) {
    setWasActive(active);
    if (active) setOpen(true);
  }
  const listId = `nav-group-${item.href.replace(/\W+/g, "-")}`;
  return (
    <div className="flex flex-col gap-0.5">
      <div className="sb-only">{folded}</div>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setOpen(!open)}
        className={cn(
          "sb-hide relative flex min-h-11 w-full items-center gap-2.5 rounded-lg px-3 text-left text-sm font-medium text-sidebar-foreground transition-colors hover:bg-muted hover:text-foreground",
          active && "bg-sidebar-accent font-semibold text-sidebar-accent-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
        )}
      >
        <NavIcon name={item.icon} className="size-[18px] shrink-0" />
        <span className="flex-1">{item.label}</span>
        <ChevronDown aria-hidden="true" className={cn("size-4 shrink-0 transition-transform duration-150", open && "rotate-180")} />
      </button>
      {open ? (
        <div id={listId}>
          <SubLinks items={item.children ?? []} pathname={pathname} />
        </div>
      ) : null}
    </div>
  );
}

/** Sidebar links. Reads the pathname, so the shell renders it inside <Suspense>. */
export function SideNavLinks({ sections, counts: serverCounts }: { sections: NavSection[]; counts?: Record<string, number> }) {
  const pathname = usePathname();
  // The bell's data (same query, refreshed every minute) carries the open doubts, so the number stays current.
  const bell = useQuery({ queryKey: inboxKey, queryFn: messagesApi.inbox, meta: { live: true, inbox: true } });
  const counts = bell.data ? { ...serverCounts, "/doubts": bell.data.doubtsOpen } : serverCounts;
  return (
    <div className="flex flex-col gap-0.5">
      {sections.map((section, i) => (
        <div key={section.label ?? i} className="flex flex-col gap-0.5">
          {section.divider ? <hr className="mx-3 my-3 border-border" /> : null}
          {section.label ? (
            <span className="sb-hide px-3 pt-5 pb-1.5 text-[11px] font-bold tracking-wider text-muted-foreground uppercase">
              {section.label}
            </span>
          ) : null}
          {section.items.map((item) => {
            const active = isActive(pathname, item.href);
            const link = (
              <Link
                key={item.href}
                href={item.href}
                // Load each section fully ahead of the click, so moving between sections is instant.
                prefetch={true}
                aria-current={active ? "page" : undefined}
                title={counts?.[item.href] ? `${item.label} (${counts[item.href]} open)` : item.label}
                className={cn(
                  "sb-center relative flex min-h-11 items-center gap-2.5 rounded-lg px-3 text-sm font-medium text-sidebar-foreground transition-colors hover:bg-muted hover:text-foreground",
                  active && "bg-sidebar-accent font-semibold text-sidebar-accent-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
                )}
              >
                <NavIcon name={item.icon} className="size-[18px] shrink-0" />
                <span className="sb-hide">{item.label}</span>
                {counts?.[item.href] ? (
                  <>
                    <Count n={counts[item.href]} />
                    <span className="sr-only">, {counts[item.href]} open</span>
                  </>
                ) : (
                  <PendingDot />
                )}
              </Link>
            );
            return item.children?.length ? <NavGroup key={item.href} item={item} active={active} pathname={pathname} folded={link} /> : link;
          })}
        </div>
      ))}
    </div>
  );
}

/** Static fallback used while the pathname is not yet known (prerender). */
export function SideNavLinksFallback({ sections }: { sections: NavSection[] }) {
  return (
    <div className="flex flex-col gap-0.5">
      {sections.map((section, i) => (
        <div key={section.label ?? i} className="flex flex-col gap-0.5">
          {section.divider ? <hr className="mx-3 my-3 border-border" /> : null}
          {section.label ? (
            <span className="sb-hide px-3 pt-5 pb-1.5 text-[11px] font-bold tracking-wider text-muted-foreground uppercase">
              {section.label}
            </span>
          ) : null}
          {section.items.map((item) => (
            <div key={item.href} className="flex flex-col gap-0.5">
              <Link
                href={item.href}
                title={item.label}
                className="sb-center flex min-h-11 items-center gap-2.5 rounded-lg px-3 text-sm font-medium text-sidebar-foreground"
              >
                <NavIcon name={item.icon} className="size-[18px] shrink-0" />
                <span className="sb-hide">{item.label}</span>
              </Link>
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
