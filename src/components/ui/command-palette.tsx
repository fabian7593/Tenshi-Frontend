"use client";

import * as DialogPrimitive from "@radix-ui/react-dialog";
import { Command } from "cmdk";
import { Search } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useTranslations } from "next-intl";

export interface CommandItem {
  id: string;
  label: string;
  icon?: LucideIcon;
  /** Extra words that also match (for example the area name). */
  keywords?: readonly string[];
}

export interface CommandGroup {
  id: string;
  heading: string;
  items: readonly CommandItem[];
}

export interface CommandPaletteProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  groups: readonly CommandGroup[];
  onSelect: (item: CommandItem) => void;
}

/** Search box over a list of commands (Ctrl/Cmd + K): type, arrows to move, Enter to run, Escape to close. */
export function CommandPalette({ open, onOpenChange, groups, onSelect }: CommandPaletteProps) {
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
          <Command loop label={t("commandPlaceholder")}>
            <div className="flex items-center gap-3 border-b border-border px-4">
              <Search className="size-[18px] shrink-0 text-muted" aria-hidden="true" />
              <Command.Input
                placeholder={t("commandPlaceholder")}
                aria-label={t("commandPlaceholder")}
                className="h-14 w-full bg-transparent text-[15px] text-text placeholder:text-muted outline-none"
              />
            </div>
            <Command.List className="max-h-[50dvh] overflow-y-auto scroll-thin p-2">
              <Command.Empty className="px-3 py-8 text-center text-sm text-muted">
                {t("commandEmpty")}
              </Command.Empty>
              {groups.map((group) => (
                <Command.Group
                  key={group.id}
                  heading={group.heading}
                  className="[&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:py-2 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:font-semibold [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-wider [&_[cmdk-group-heading]]:text-muted"
                >
                  {group.items.map((item) => (
                    <Command.Item
                      key={item.id}
                      value={`${group.heading} ${item.label}`}
                      keywords={item.keywords === undefined ? undefined : [...item.keywords]}
                      onSelect={() => {
                        onSelect(item);
                      }}
                      className="flex min-h-11 cursor-pointer items-center gap-3 rounded-md px-3 text-sm text-text transition-colors duration-[var(--duration)] hover:bg-surface-hover active:bg-surface-2 data-[selected=true]:bg-accent-soft [&_svg]:size-[18px] [&_svg]:text-muted"
                    >
                      {item.icon === undefined ? null : <item.icon aria-hidden="true" />}
                      {item.label}
                    </Command.Item>
                  ))}
                </Command.Group>
              ))}
            </Command.List>
          </Command>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
