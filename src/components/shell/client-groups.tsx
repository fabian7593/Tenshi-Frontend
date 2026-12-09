"use client";

import { Check } from "lucide-react";
import { useTranslations } from "next-intl";
import {
  Badge,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
} from "@/components/ui";
import type { ShellClientGroup } from "./types";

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
      <DropdownMenuSeparator />
      <DropdownMenuLabel>{t("clients.title", { agency: group.agencyName })}</DropdownMenuLabel>
      {group.items.map((item) => (
        <DropdownMenuItem
          key={item.id}
          disabled={item.suspended === true}
          aria-current={item.current === true ? "true" : undefined}
          onSelect={() => {
            if (item.current !== true) onEnter(item.id);
          }}
        >
          <span className="min-w-0 flex-1 truncate">{item.name}</span>
          {item.suspended === true ? (
            <Badge tone="warning" className="ms-3">
              {t("company.suspended")}
            </Badge>
          ) : null}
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
              disabled={item.suspended === true}
              aria-current={item.current === true ? "true" : undefined}
              onClick={() => {
                if (item.current !== true) onEnter(item.id);
              }}
              className="flex min-h-12 w-full cursor-pointer items-center gap-3 rounded-md px-3 py-2 text-start text-sm hover:bg-surface-hover disabled:cursor-not-allowed disabled:opacity-70"
            >
              <span className="min-w-0 flex-1 truncate">{item.name}</span>
              {item.suspended === true ? (
                <Badge tone="warning">{t("company.suspended")}</Badge>
              ) : null}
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
