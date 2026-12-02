/*

Author : Rajveer Sharma
Date : 18 Nov 2026
@ Nxtwave

*/

import Link from "next/link";
import { cookies } from "next/headers";
import { Suspense } from "react";
import { Brand } from "@/common/components/brand";
import { ProfileMenu } from "@/modules/shell/profile-menu";
import { SidebarFrame } from "@/modules/shell/sidebar-frame";
import { SIDEBAR_COOKIE } from "@/modules/shell/sidebar-cookie";
import { initials } from "@/common/auth/roles";
import { getOptionalStudent } from "@/common/auth/student/session";
import { studentSignOut } from "@/modules/student/actions";
import { ViewAsBanner } from "@/modules/shell/view-as";
import { NextContestMini, PortalNav } from "@/modules/student/components/portal-nav";
import { upcomingContests } from "@/modules/students/upcoming-contests";

/**
 * The student portal frame, the same shape as the staff app: on large screens a side panel pinned
 * to the left (logo, the portal's pages, the next LeetCode contest, the student's profile and sign
 * out) that folds into an icon rail with the handle on its edge, remembered in the same cookie as
 * the staff sidebar; on small screens a top bar with the pages as a scrolling row. No staff
 * navigation, and no visible scrollbars (globals.css).
 */
async function StudentShell({ children }: { children: React.ReactNode }) {
  const [student, store, [next]] = await Promise.all([getOptionalStudent(), cookies(), upcomingContests(1)]);
  const collapsed = store.get(SIDEBAR_COOKIE)?.value === "collapsed";
  const profile = student ? { name: student.name, role: student.niatId, initials: initials(student.name) } : null;
  return (
    <div className="flex min-h-app flex-col lg:flex-row">
      <SidebarFrame
        initialCollapsed={collapsed}
        className="hidden shrink-0 flex-col gap-1 border-r border-sidebar-border bg-sidebar px-3.5 py-5 lg:sticky lg:top-0 lg:flex lg:h-app lg:w-64 lg:self-start"
      >
        <div className="sb-col mb-5 flex shrink-0 items-center gap-2">
          <Link href="/me" aria-label="NxtOne home" className="sb-hide flex min-w-0 items-center rounded-lg px-2 py-1.5">
            <Brand size="sm" />
          </Link>
          <Link href="/me" aria-label="NxtOne home" className="sb-only flex size-10 items-center justify-center rounded-lg">
            {/* eslint-disable-next-line @next/next/no-img-element -- tiny static mark */}
            <img src="/icon.svg" alt="" width={30} height={30} />
          </Link>
        </div>
        <div className="-mx-1 min-h-0 flex-1 overflow-y-auto overscroll-contain px-1">
          <PortalNav variant="side" />
        </div>
        <div className="flex shrink-0 flex-col gap-3 pt-3">
          <NextContestMini contest={next ?? null} />
          {profile ? <ProfileMenu name={profile.name} role={profile.role} initials={profile.initials} signOutAction={studentSignOut} /> : null}
        </div>
      </SidebarFrame>

      <div className="flex min-w-0 flex-1 flex-col">
        {student?.viewedBy ? (
          <ViewAsBanner name={student.name} role={`Student · ${student.niatId}`} by={student.viewedBy.name} backTo={`/students/${student.niatId}`} />
        ) : null}
        <header className="sticky top-0 z-30 border-b border-border bg-background/90 backdrop-blur lg:hidden">
          <div className="flex h-14 items-center justify-between gap-3 px-4 sm:px-6">
            <Link href="/me" aria-label="NxtOne home">
              <Brand size="sm" />
            </Link>
            {profile ? <ProfileMenu variant="header" name={profile.name} role={profile.role} initials={profile.initials} signOutAction={studentSignOut} /> : null}
          </div>
          <PortalNav variant="top" />
        </header>
        <main id="main" className="mx-auto flex w-full max-w-[1280px] min-w-0 flex-col gap-6 px-4 py-6 sm:px-8 sm:py-8 lg:px-10 lg:pb-14">
          {children}
        </main>
      </div>
    </div>
  );
}

function ShellFallback() {
  return (
    <div className="flex min-h-app flex-col lg:flex-row" aria-busy="true">
      <div className="hidden border-r border-sidebar-border bg-sidebar lg:sticky lg:top-0 lg:block lg:h-app lg:w-64 lg:shrink-0" />
      <div className="h-[106px] border-b border-border lg:hidden" />
      <div className="flex-1" />
    </div>
  );
}

/** The session and the sidebar cookie are request-time data, so with Cache Components the frame sits in its own Suspense boundary. */
export default function StudentLayout({ children }: LayoutProps<"/me">) {
  return (
    <div className="student-palette min-h-app overflow-x-clip bg-background">
      <Suspense fallback={<ShellFallback />}>
        <StudentShell>{children}</StudentShell>
      </Suspense>
    </div>
  );
}
