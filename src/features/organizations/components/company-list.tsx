"use client";

import { Check } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { Badge, Button, initialsOf } from "@/components/ui";
import { roleLabelOf } from "@/components/shell/role-label";

export interface CompanyListItem {
  id: string;
  name: string;
  /** Code of the role of the person in that company (empty when the backend does not say). */
  role?: string;
  /** The name of that role as the company sees it: shown before the code (`null` or missing: the code, translated). */
  roleName?: string | null;
  current: boolean;
  /** The platform suspended the company: it shows a mark and cannot be entered. */
  suspended?: boolean;
  /** Why, when the backend tells this person (the owner). */
  suspendedReason?: string | null;
}

/**
 * The companies of the person (the same list as the switcher): the role of each, the current one marked and a button
 * to enter any other, with the same action as the switcher.
 */
export function CompanyList({
  items,
  enter,
}: {
  items: readonly CompanyListItem[];
  enter: (organizationId: string) => Promise<void>;
}) {
  const t = useTranslations("organizations.companiesTab");
  const shell = useTranslations("shell");
  const [pending, startTransition] = useTransition();
  /** The company being entered: only its button spins. */
  const [entering, setEntering] = useState<string | null>(null);
  const roleLabel = (item: CompanyListItem): string | null =>
    roleLabelOf(item, (code) => (shell.has(`roles.${code}`) ? shell(`roles.${code}`) : null));
  return (
    <ul className="m-0 flex list-none flex-col gap-3 p-0" data-testid="my-companies">
      {items.map((item) => {
        const role = roleLabel(item);
        return (
          <li
            key={item.id}
            data-testid="my-company"
            className="flex flex-wrap items-center gap-3 rounded-lg border border-border bg-surface p-4"
          >
            <span
              aria-hidden="true"
              className="grid size-[30px] shrink-0 place-items-center rounded-md bg-accent text-xs font-bold text-accent-contrast"
            >
              {initialsOf(item.name)}
            </span>
            <div className="min-w-0 flex-1 basis-48">
              <b className="block break-words">{item.name}</b>
              {role === null ? null : <div className="text-xs text-muted">{role}</div>}
              {item.suspended === true && item.suspendedReason ? (
                <div className="mt-1 break-words text-xs text-muted" data-testid="suspended-reason">
                  {t("suspendedReason", { reason: item.suspendedReason })}
                </div>
              ) : null}
            </div>
            {item.suspended === true ? (
              <Badge tone="warning">{t("suspended")}</Badge>
            ) : item.current ? (
              <Badge tone="accent" aria-current="true">
                <Check className="me-1 size-3.5" aria-hidden="true" />
                {t("current")}
              </Badge>
            ) : (
              <Button
                variant="secondary"
                loading={pending && entering === item.id}
                disabled={pending && entering !== item.id}
                aria-label={t("enterCompany", { name: item.name })}
                onClick={() => {
                  setEntering(item.id);
                  startTransition(() => enter(item.id));
                }}
              >
                {t("enter")}
              </Button>
            )}
          </li>
        );
      })}
    </ul>
  );
}
