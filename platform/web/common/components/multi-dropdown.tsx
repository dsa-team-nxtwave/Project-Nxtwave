/*

Author : Rajveer Sharma
Date : 02 Dec 2026
@ Nxtwave

*/

"use client";

import { Combobox } from "@base-ui/react/combobox";
import { Select } from "@base-ui/react/select";
import { Check, ChevronDown, Search } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { DropdownOption } from "@/common/lib/options";
import { matchesSearch } from "@/common/lib/search";
import { zoomAnchor } from "@/common/lib/zoom-anchor";
import { cn } from "@/common/lib/utils";

/** Lists longer than this get a search box at the top (as in Dropdown). */
const SEARCH_FROM = 10;

const TRIGGER =
  "inline-flex h-10 min-w-0 cursor-pointer items-center justify-between gap-2 rounded-lg border border-input bg-card px-3 text-left text-sm text-foreground outline-none transition-[color,background-color,box-shadow] select-none hover:bg-muted/60 focus-visible:ring-3 focus-visible:ring-ring/50 data-[popup-open]:ring-3 data-[popup-open]:ring-ring/30 disabled:cursor-not-allowed disabled:opacity-60";
const POPUP =
  "flex max-h-[min(22rem,var(--available-height))] min-w-[max(var(--anchor-width),11rem)] max-w-[min(28rem,calc(100vw-2rem))] origin-(--transform-origin) flex-col overflow-hidden rounded-xl border border-border bg-popover text-popover-foreground shadow-lg outline-none transition-[opacity,transform] duration-100 data-[ending-style]:scale-95 data-[ending-style]:opacity-0 data-[starting-style]:scale-95 data-[starting-style]:opacity-0";
const LIST = "min-h-0 flex-1 overflow-y-auto overscroll-contain p-1 outline-none";
const ITEM =
  "flex min-h-9 cursor-pointer items-center gap-2 rounded-md px-2.5 py-1.5 text-sm outline-none select-none data-[disabled]:cursor-not-allowed data-[disabled]:opacity-50 data-[highlighted]:bg-accent data-[highlighted]:text-accent-foreground data-[selected]:font-semibold";

/** A tick box drawn in front of each option, so it reads as "pick any number". */
function Box({ on }: { on: boolean }) {
  return (
    <span aria-hidden="true" className={cn("flex size-4 shrink-0 items-center justify-center rounded border", on ? "border-primary bg-primary text-primary-foreground" : "border-input")}>
      {on ? <Check className="size-3" /> : null}
    </span>
  );
}

/**
 * A dropdown where any number of options can be ticked (shop-style filters). The picks are kept
 * comma-separated in a hidden input called `name`; the enclosing filter form (LiveForm) is told once
 * the list closes, so ticking several reloads the page once. Nothing ticked reads `placeholder`.
 */
export function MultiDropdown({
  name,
  options,
  defaultValue,
  placeholder = "Any",
  searchPlaceholder = "Search…",
  className,
  "aria-label": ariaLabel,
}: {
  name: string;
  options: readonly DropdownOption[];
  /** Comma-separated, as in the URL. */
  defaultValue?: string;
  placeholder?: string;
  searchPlaceholder?: string;
  className?: string;
  "aria-label"?: string;
}) {
  const known = (v: string) => options.some((o) => o.value === v);
  const [picked, setPicked] = useState<string[]>(() => (defaultValue ?? "").split(",").filter((v) => v && known(v)));
  const hidden = useRef<HTMLInputElement>(null);
  const dirty = useRef(false);
  const [button, setButton] = useState<HTMLButtonElement | null>(null);
  const anchor = useMemo(() => zoomAnchor(() => button), [button]);

  // Inside a <label>: name the button after it (as Dropdown does).
  useEffect(() => {
    const label = button?.closest("label");
    if (!button || !label || ariaLabel) return;
    if (!label.id) label.id = `${button.id || "multi-dropdown"}-label`;
    button.setAttribute("aria-labelledby", label.id);
  }, [button, ariaLabel]);

  function change(next: string[]) {
    // Keep the menu's order, whatever order they were ticked in.
    setPicked(options.filter((o) => next.includes(o.value)).map((o) => o.value));
    dirty.current = true;
  }
  function closed(open: boolean) {
    if (open || !dirty.current) return;
    dirty.current = false;
    // Let the hidden input take the new value first, then apply the form.
    requestAnimationFrame(() => hidden.current?.dispatchEvent(new Event("input", { bubbles: true })));
  }

  const first = options.find((o) => o.value === picked[0]);
  const label = (
    <span className={cn("truncate", !picked.length && "text-muted-foreground")}>
      {!picked.length ? placeholder : picked.length === 1 ? first?.label : `${first?.label} +${picked.length - 1}`}
    </span>
  );
  const trigger = cn(TRIGGER, className);
  const chevron = <ChevronDown aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />;
  const field = <input ref={hidden} type="hidden" name={name} value={picked.join(",")} />;

  if (options.length > SEARCH_FROM) {
    const selected = options.filter((o) => picked.includes(o.value));
    return (
      <>
        {field}
        <Combobox.Root
          multiple
          items={options}
          value={selected}
          onValueChange={(next: DropdownOption[]) => change(next.map((o) => o.value))}
          onOpenChange={closed}
          itemToStringLabel={(o: DropdownOption) => o.label}
          filter={(o: DropdownOption, query: string) => matchesSearch(query, o.label)}
          isItemEqualToValue={(a: DropdownOption, b: DropdownOption) => a.value === b.value}
        >
          <Combobox.Trigger ref={setButton} className={trigger} aria-label={ariaLabel}>
            {label}
            {chevron}
          </Combobox.Trigger>
          <Combobox.Portal>
            <Combobox.Positioner anchor={anchor} positionMethod="fixed" sideOffset={4} align="start" className="z-50">
              <Combobox.Popup className={POPUP}>
                <div className="flex items-center gap-2 border-b border-border px-3">
                  <Search aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
                  <Combobox.Input placeholder={searchPlaceholder} className="h-10 w-full min-w-0 bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground" />
                </div>
                <Combobox.Empty className="px-3 py-6 text-center text-[13px] text-muted-foreground empty:hidden">No matches</Combobox.Empty>
                <Combobox.List className={LIST}>
                  {(o: DropdownOption) => (
                    <Combobox.Item key={o.value} value={o} disabled={o.disabled} className={ITEM}>
                      <Box on={picked.includes(o.value)} />
                      <span className="flex-1 truncate">{o.label}</span>
                    </Combobox.Item>
                  )}
                </Combobox.List>
              </Combobox.Popup>
            </Combobox.Positioner>
          </Combobox.Portal>
        </Combobox.Root>
      </>
    );
  }

  return (
    <>
      {field}
      <Select.Root multiple items={options} value={picked} onValueChange={(next: string[]) => change(next)} onOpenChange={closed}>
        <Select.Trigger ref={setButton} className={trigger} aria-label={ariaLabel}>
          {label}
          {chevron}
        </Select.Trigger>
        <Select.Portal>
          <Select.Positioner anchor={anchor} positionMethod="fixed" sideOffset={4} align="start" alignItemWithTrigger={false} className="z-50">
            <Select.Popup className={POPUP}>
              <Select.List className={LIST}>
                {options.map((o) => (
                  <Select.Item key={o.value} value={o.value} disabled={o.disabled} className={ITEM}>
                    <Box on={picked.includes(o.value)} />
                    <Select.ItemText className="flex-1 truncate">{o.label}</Select.ItemText>
                  </Select.Item>
                ))}
              </Select.List>
            </Select.Popup>
          </Select.Positioner>
        </Select.Portal>
      </Select.Root>
    </>
  );
}
