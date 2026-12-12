"use client";

import { Check } from "lucide-react";
import { useTranslations } from "next-intl";
import {
  Badge,
  cn,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
} from "@/components/ui";
import { pausedLook } from "./company-parts";
import type { ShellClientGroup } from "./types";

type ClientItem = ShellClientGroup["items"][number];

/** The name of a client space; a paused one says, under it, that the agency resumes it from Clients. */
function ClientName({ item }: { item: ClientItem }) {
  const t = useTranslations("shell.clients");
  return (
    <span className="min-w-0 flex-1">
      <span className="block truncate">{item.name}</span>
      {item.paused === true ? (
        <span
          className="mt-0.5 block whitespace-normal break-words text-xs font-normal text-muted"
          data-testid="paused-note"
        >
          {t("pausedNote")}
        </span>
      ) : null}
    </span>
  );
}

/** "Suspended" or "Paused" next to a client space that cannot be entered. */
function ClientState({ item, className }: { item: ClientItem; className?: string }) {
  const t = useTranslations("shell.company");
  if (item.suspended === true)
    return (
      <Badge tone="warning" className={className}>
        {t("suspended")}
      </Badge>
    );
  if (item.paused === true)
    return (
      <Badge tone="neutral" className={className}>
        {t("paused")}
      </Badge>
    );
  return null;
}

/** "Clients of {agency}" in the switcher of a computer: one labelled group per agency, one item per client space. */
export function ClientGroupsMenu({
  groups,
  onEnter,
}: {
  groups: readonly ShellClientGroup[];
  onEnter: (id: string) => void;
}) {
  const t = useTranslations("shell");
  return groups.map((group) => (
    <DropdownMenuGroup key={group.agencyName} data-testid="client-group">
      {/* Inside the scrolling list: the usual negative margin of a separator would make it scroll sideways */}
      <DropdownMenuSeparator className="mx-0" />
      <DropdownMenuLabel>{t("clients.title", { agency: group.agencyName })}</DropdownMenuLabel>
      {group.items.map((item) => (
        <DropdownMenuItem
          key={item.id}
          disabled={item.suspended === true || item.paused === true}
          className={pausedLook(item)}
          aria-current={item.current === true ? "true" : undefined}
          onSelect={() => {
            if (item.current !== true) onEnter(item.id);
          }}
        >
          <ClientName item={item} />
          <ClientState item={item} className="ms-3" />
          {item.current === true ? (
            <Check className="ms-3 size-4 text-accent" aria-label={t("clients.current")} />
          ) : null}
        </DropdownMenuItem>
      ))}
    </DropdownMenuGroup>
  ));
}

/** The same groups in the bottom sheet of a phone. */
export function ClientGroupsSheet({
  groups,
  onEnter,
}: {
  groups: readonly ShellClientGroup[];
  onEnter: (id: string) => void;
}) {
  const t = useTranslations("shell");
  return groups.map((group) => (
    <section
      key={group.agencyName}
      aria-label={t("clients.title", { agency: group.agencyName })}
      data-testid="client-group"
    >
      <h3 className="m-0 px-3 py-2 text-xs font-semibold uppercase tracking-wide text-muted">
        {t("clients.title", { agency: group.agencyName })}
      </h3>
      <ul className="m-0 flex list-none flex-col gap-1 p-0">
        {group.items.map((item) => (
          <li key={item.id}>
            <button
              type="button"
              disabled={item.suspended === true || item.paused === true}
              aria-current={item.current === true ? "true" : undefined}
              onClick={() => {
                if (item.current !== true) onEnter(item.id);
              }}
              className={cn(
                "flex min-h-12 w-full cursor-pointer items-center gap-3 rounded-md px-3 py-2 text-start text-sm hover:bg-surface-hover disabled:cursor-not-allowed disabled:opacity-70",
                pausedLook(item),
              )}
            >
              <ClientName item={item} />
              <ClientState item={item} />
              {item.current === true ? (
                <Check className="size-4 text-accent" aria-label={t("clients.current")} />
              ) : null}
            </button>
          </li>
        ))}
      </ul>
    </section>
  ));
}
