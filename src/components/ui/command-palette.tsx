"use client";

import * as DialogPrimitive from "@radix-ui/react-dialog";
import { Command, defaultFilter } from "cmdk";
import { Search } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useLayoutEffect, useRef, useState } from "react";
import { cn } from "./cn";

export interface CommandItem {
  id: string;
  label: string;
  icon?: LucideIcon;
  /** Extra words that also match (for example the area name). */
  keywords?: readonly string[];
  /** A second line under the name, for example the text that was found. */
  detail?: string;
  /** What choosing it does. Without it, the owner of the palette decides by the id. */
  run?: () => void;
}

export interface CommandGroup {
  id: string;
  heading: string;
  items: readonly CommandItem[];
}

/**
 * What somebody else found for the words written (a server, for example). It keeps the order it comes in and is never
 * filtered here: who found it already decided what it is about.
 */
export interface CommandFound {
  /** Rows over the commands. */
  top: readonly CommandItem[];
  /** Groups under the commands: they arrive later and never move what is over them. */
  groups: readonly CommandGroup[];
  /** One line at the foot: it is looking, nothing was found... Screen readers hear it too. */
  note: string | null;
  /** What only a screen reader needs to hear when there is no note: how many results came. */
  heard?: string | null;
  /** What to say when no command matches, instead of "Nothing matches your search". */
  empty?: string | null;
}

export interface CommandPaletteProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  groups: readonly CommandGroup[];
  onSelect: (item: CommandItem) => void;
  /** Told of each change of what is written. */
  onQuery?: (query: string) => void;
  found?: CommandFound | null;
}

/** How the rows of `found` are called inside the list: the filter leaves them alone. */
const FOUND = "found:";
const filter: typeof defaultFilter = (value, search, keywords) =>
  value.startsWith(FOUND) ? 0 : defaultFilter(value, search, keywords);

const GROUP =
  "[&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:py-2 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:font-semibold [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-wider [&_[cmdk-group-heading]]:text-muted";

function Row({
  item,
  value,
  onSelect,
}: {
  item: CommandItem;
  value: string;
  onSelect: (item: CommandItem) => void;
}) {
  return (
    <Command.Item
      value={value}
      keywords={item.keywords === undefined ? undefined : [...item.keywords]}
      onSelect={() => {
        onSelect(item);
      }}
      className={cn(
        "flex min-h-11 cursor-pointer items-center gap-3 rounded-md px-3 text-sm text-text transition-colors duration-[var(--duration)] hover:bg-surface-hover active:bg-surface-2 data-[selected=true]:bg-accent-soft [&_svg]:size-[18px] [&_svg]:shrink-0 [&_svg]:text-muted",
        item.detail !== undefined && "py-2",
      )}
    >
      {item.icon === undefined ? null : <item.icon aria-hidden="true" />}
      {item.detail === undefined ? (
        item.label
      ) : (
        <span className="flex min-w-0 flex-col gap-0.5 [overflow-wrap:anywhere]">
          <span className="line-clamp-2">{item.label}</span>
          <span className="line-clamp-2 text-[13px] text-muted">{item.detail}</span>
        </span>
      )}
    </Command.Item>
  );
}

/**
 * Search box over a list of commands (Ctrl/Cmd + K): type, arrows to move, Enter to run, Escape to close. [found] adds
 * what comes from elsewhere for the same words; the commands answer at once, with it or without it.
 */
export function CommandPalette({ open, onOpenChange, ...body }: CommandPaletteProps) {
  const t = useTranslations("ui");
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-overlay animate-[tw-fade-in_var(--duration)_var(--ease)]" />
        <DialogPrimitive.Content
          aria-describedby={undefined}
          className="fixed start-1/2 top-[12vh] z-50 w-[calc(100%-2rem)] max-w-xl -translate-x-1/2 overflow-hidden rounded-lg border border-border bg-surface shadow-pop animate-[tw-pop-in_var(--duration)_var(--ease)] rtl:translate-x-1/2"
        >
          <DialogPrimitive.Title className="sr-only">{t("commandTitle")}</DialogPrimitive.Title>
          <PaletteBody {...body} />
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

function PaletteBody({
  groups,
  onSelect,
  onQuery,
  found = null,
}: Omit<CommandPaletteProps, "open" | "onOpenChange">) {
  const t = useTranslations("ui");
  const [query, setQuery] = useState("");
  const [chosen, setChosen] = useState("");
  /** The value the library was given last. */
  const given = useRef("");
  const list = useRef<HTMLDivElement>(null);
  const commands = useRef<HTMLDivElement>(null);

  // After each letter the library lights the first row, which would be a row of `found.top`. The commands come first for
  // the Enter key: whoever types "credits" and Enter goes to Credits, as without it. The library trims the value, so the
  // blank only tells it to take the same row again.
  useLayoutEffect(() => {
    const best = commands.current?.querySelector('[cmdk-item=""]')?.getAttribute("data-value");
    if (query === "" || best === null || best === undefined) return;
    setChosen(given.current === best ? `${best} ` : best);
  }, [query]);
  useLayoutEffect(() => {
    given.current = chosen;
  }, [chosen]);

  // What was found lights its first row only when nothing is lit: it never takes the light from the row somebody is on
  useLayoutEffect(() => {
    const rows = [...(list.current?.querySelectorAll('[cmdk-item=""]') ?? [])];
    if (found === null || rows.some((row) => row.getAttribute("aria-selected") === "true")) return;
    const first = rows[0]?.getAttribute("data-value");
    if (first !== null && first !== undefined) setChosen(first);
  }, [found]);

  const top = found?.top ?? [];
  const under = found?.groups ?? [];
  const note = found?.note ?? null;
  const alone = top.length === 0 && under.length === 0 && note === null;
  const empty = found?.empty ?? (alone ? t("commandEmpty") : null);
  return (
    <Command
      loop
      label={t("commandPlaceholder")}
      filter={filter}
      value={chosen}
      onValueChange={setChosen}
    >
      <div className="flex items-center gap-3 border-b border-border px-4">
        <Search className="size-[18px] shrink-0 text-muted" aria-hidden="true" />
        <Command.Input
          placeholder={t("commandPlaceholder")}
          aria-label={t("commandPlaceholder")}
          onValueChange={(value) => {
            setQuery(value);
            onQuery?.(value);
          }}
          className="h-14 w-full bg-transparent text-[15px] text-text placeholder:text-muted outline-none"
        />
      </div>
      <Command.List ref={list} className="max-h-[50dvh] overflow-y-auto scroll-thin p-2">
        {top.length === 0 ? null : (
          <Command.Group forceMount>
            {top.map((item) => (
              <Row key={item.id} item={item} value={`${FOUND}${item.id}`} onSelect={onSelect} />
            ))}
          </Command.Group>
        )}
        {empty === null ? null : (
          <Command.Empty className="px-3 py-8 text-center text-sm text-muted">
            {empty}
          </Command.Empty>
        )}
        <div ref={commands}>
          {groups.map((group) => (
            <Command.Group key={group.id} heading={group.heading} className={GROUP}>
              {group.items.map((item) => (
                <Row
                  key={item.id}
                  item={item}
                  value={`${group.heading} ${item.label}`}
                  onSelect={onSelect}
                />
              ))}
            </Command.Group>
          ))}
        </div>
        {under.map((group) => (
          <Command.Group key={group.id} heading={group.heading} forceMount className={GROUP}>
            {group.items.map((item) => (
              <Row key={item.id} item={item} value={`${FOUND}${item.id}`} onSelect={onSelect} />
            ))}
          </Command.Group>
        ))}
      </Command.List>
      {/* Always there, so a screen reader hears it change; under the list, so it moves nothing */}
      <p
        role="status"
        className={cn(
          "m-0 text-[13px] text-muted",
          note !== null && "border-t border-border px-5 py-2.5",
        )}
      >
        {note ?? <span className="sr-only">{found?.heard}</span>}
      </p>
    </Command>
  );
}
