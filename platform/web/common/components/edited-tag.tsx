/*

Author : soumya ranjan sahoo
Date : 30 Nov 2026
@ Nxtwave

*/

/**
 * "Edited" on an interaction that was changed after it was logged (Inspect → Edit). Hover (or a
 * screen reader) gives who made the last edit and when. Renders nothing for an unedited one.
 */

/** "30 Nov 2026, 4:15 pm" in India time: the same on the server and in the browser. */
export function editedWhen(iso: string): string {
  return new Date(iso).toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
}

export function EditedTag({ edited, className = "" }: { edited?: { by: string; at: string } | null; className?: string }) {
  if (!edited) return null;
  const detail = `Edited by ${edited.by} on ${editedWhen(edited.at)}`;
  return (
    <span
      title={detail}
      aria-label={detail}
      className={`inline-flex w-fit items-center rounded-md border border-border bg-muted px-1.5 text-[11px] font-semibold whitespace-nowrap text-muted-foreground ${className}`}
    >
      Edited
    </span>
  );
}
