/*

Author : Rajveer Sharma
Date : 02 Dec 2026
@ Nxtwave

*/

"use client";

import { useEffect } from "react";

/**
 * Clicking anywhere on a date field opens its calendar (browsers otherwise open it only from the small
 * icon). One listener for the whole page; fields that are disabled or read-only are left alone.
 */
export function DateInputOpener() {
  useEffect(() => {
    const open = (e: MouseEvent) => {
      const el = e.target;
      if (!(el instanceof HTMLInputElement) || (el.type !== "date" && el.type !== "datetime-local") || el.disabled || el.readOnly) return;
      try {
        el.showPicker?.();
      } catch {
        // Some browsers refuse outside a direct user action; the field still works as typed.
      }
    };
    document.addEventListener("click", open);
    return () => document.removeEventListener("click", open);
  }, []);
  return null;
}
