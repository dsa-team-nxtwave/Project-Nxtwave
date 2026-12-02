/*

Author : Rajveer Sharma
Date : 18 Nov 2026
@ Nxtwave

*/

import { Suspense } from "react";
import { StatusPill } from "@/common/components/chips";
import { PageHeader } from "@/common/components/page-header";
import { SectionCard } from "@/common/components/section-card";
import { Skeleton } from "@/common/ui/skeleton";
import { requireAccess } from "@/common/auth/guard";
import { assignableRoles, isAdminRole } from "@/common/auth/roles";
import { listStaff } from "@/modules/admin/staff-data";
import { AddStaffForm } from "@/modules/admin/components/staff-controls";
import { StaffTable } from "@/modules/admin/components/staff-table";

export const metadata = { title: "Staff and Roles" };

async function StaffContent() {
  const user = await requireAccess("/admin/staff");
  const { rows: all, sample } = await listStaff(user);
  const rows = all.filter((r) => r.active);
  const deactivated = all.length - rows.length;
  const roles = assignableRoles(user.role);
  const senior = user.role === "senior_instructor";
  // Owners and admins see and change each SDI's Senior SDI (their team).
  const seniors = isAdminRole(user.role) && !sample ? rows.filter((r) => r.role === "senior_instructor").map((r) => ({ id: r.id, name: r.name })) : [];
  // …and each Senior SDI's manager (an admin or super admin).
  const managers = isAdminRole(user.role) && !sample ? rows.filter((r) => r.role !== null && isAdminRole(r.role)).map((r) => ({ id: r.id, name: r.name })) : [];

  return (
    <>
      <PageHeader
        title={senior ? "My team" : "Staff & roles"}
        actions={sample ? <StatusPill>Sample data · no database connected</StatusPill> : null}
      />
      {roles.length && !sample ? (
        <SectionCard title="Add a Person" description="They sign in with the default first password (or one you set here), then choose their own.">
          <AddStaffForm roles={roles} />
        </SectionCard>
      ) : null}
      <SectionCard
        title={`${rows.length} active`}
        description={
          deactivated
            ? `${deactivated} deactivated ${deactivated === 1 ? "person is" : "people are"} with the super admins, who reactivate or delete.`
            : "Deactivated people go to the super admins, who reactivate or delete."
        }
        bodyClassName="px-0 pb-2"
      >
        <StaffTable rows={rows} roles={roles} mode={roles.length && !sample ? "active" : "readonly"} viewerRole={sample ? undefined : user.role} seniors={seniors} managers={managers} />
      </SectionCard>
    </>
  );
}

export default function StaffPage() {
  return (
    <Suspense fallback={<Skeleton className="h-[560px] rounded-xl" />}>
      <StaffContent />
    </Suspense>
  );
}
