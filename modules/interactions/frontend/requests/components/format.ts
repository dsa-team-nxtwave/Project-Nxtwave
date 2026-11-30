/*

Author : Rajveer Sharma
Date : 30 Nov 2026
@ Nxtwave

*/

/** Dates and times on the interaction-request screens, always in IST. */
const dayFmt = new Intl.DateTimeFormat("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
const atFmt = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });

/** "Tue, 1 Dec" for a YYYY-MM-DD date. */
export const slotDay = (ymd: string) => dayFmt.format(new Date(`${ymd}T00:00:00Z`));
/** "Tue, 1 Dec · 16:00–17:00" */
export const slotLabel = (s: { date: string; start: string; end: string }) => `${slotDay(s.date)} · ${s.start}–${s.end}`;
/** "30 Nov, 4:05 pm" for an ISO timestamp. */
export const at = (iso: string | null) => (iso ? atFmt.format(new Date(iso)) : "—");

/** "12 min", "3 h 5 min", "2 days" since an ISO time. */
export function waited(iso: string, now = Date.now()) {
  const min = Math.max(0, Math.floor((now - new Date(iso).getTime()) / 60_000));
  if (min < 60) return `${min} min`;
  if (min < 24 * 60) return `${Math.floor(min / 60)} h${min % 60 ? ` ${min % 60} min` : ""}`;
  const days = Math.floor(min / (24 * 60));
  return `${days} day${days === 1 ? "" : "s"}`;
}
