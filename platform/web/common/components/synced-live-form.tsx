/*

Author : Rajveer Sharma
Date : 30 Nov 2026
@ Nxtwave

*/

"use client";

import { useEffect, useRef, useState } from "react";
import { LiveForm } from "@/common/components/live-form";
import { useResetWhenShown } from "@/common/lib/use-reset-when-shown";

/**
 * A LiveForm whose fields follow the page's URL when it changes from outside the form (a link
 * such as "Clear filters" or a By person number, Back/Forward). Without this the fields keep what
 * they showed before, and the next keystroke would rebuild the URL from those stale fields.
 *
 * `values`: the value each named field should hold for the URL on screen. A field the user is typing
 * in right now is left alone, so a slow page load never overwrites newer typing.
 */
export function SyncedLiveForm({ values, children, ...rest }: { values: Record<string, string> } & Omit<React.ComponentProps<typeof LiveForm>, "ref">) {
  const form = useRef<HTMLFormElement>(null);
  const [version, setVersion] = useState(0);
  // After a reload of the fields that took focus away from the form, focus goes to its first field.
  const refocus = useRef(false);

  useResetWhenShown(() => {
    const el = form.current;
    if (!el) return;
    const data = new FormData(el);
    const active = document.activeElement;
    const stale = Object.entries(values).some(([name, value]) => {
      const field = el.elements.namedItem(name);
      if (field instanceof HTMLInputElement && field === active) return false;
      return String(data.get(name) ?? "").trim() !== value;
    });
    if (!stale) return;
    refocus.current = !!active && el.contains(active);
    setVersion((v) => v + 1);
  }, JSON.stringify(values));

  useEffect(() => {
    if (!refocus.current) return;
    refocus.current = false;
    form.current?.querySelector<HTMLElement>("input:not([type=hidden]), button")?.focus();
  }, [version]);

  return (
    <LiveForm key={version} ref={form} {...rest}>
      {children}
    </LiveForm>
  );
}
