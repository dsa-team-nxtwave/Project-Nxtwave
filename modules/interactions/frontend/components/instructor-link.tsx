/*

Author : soumya ranjan sahoo
Date : 11 Dec 2026
@ Nxtwave

*/

import { IntentLink } from "@/common/components/intent-link";
import { cn } from "@/common/lib/utils";

/** An instructor's profile: their students and the interactions they took. */
export const instructorHref = (name: string) => `/interactions/instructor?${new URLSearchParams({ name })}`;

/** An instructor's name, opening their profile. No instructor ("", "—", "Unassigned"): plain text. */
export function InstructorLink({ name, className }: { name: string; className?: string }) {
  if (!name || name === "—" || name === "Unassigned") return <>{name || "—"}</>;
  return (
    <IntentLink href={instructorHref(name)} className={cn("hover:text-primary hover:underline", className)}>
      {name}
    </IntentLink>
  );
}
