"use client";

import { Check } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { Badge, Button, cn, InfoTip, initialsOf, Input, Pagination } from "@/components/ui";
import { KindBadge } from "@/components/shell/company-parts";
import { roleLabelOf } from "@/components/shell/role-label";
import { SWITCHER_SEARCH_MIN } from "@/components/shell/org-switcher-lists";
import { filterByName } from "@/lib/text-search";

/** "My companies" shows this many at a time. */
export const COMPANIES_PAGE_SIZE = 20;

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
  /** Agency, client space of an agency (named only when the backend sends it) or standard (no mark). */
  kind?: "standard" | "agency" | "client";
  agencyName?: string | null;
  /** A client space its agency paused: grey, marked, and it cannot be entered. */
  paused?: boolean;
  /** That company suspended the person: marked, with the way to come back. */
  onHold?: boolean;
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
  const [pending, startTransition] = useTransition();
  /** The company being entered: only its button spins. */
  const [entering, setEntering] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  // The list arrives whole: search and pages happen here, from the same size as the switcher's search
  const searchable = items.length >= SWITCHER_SEARCH_MIN;
  const found = filterByName(items, searchable ? query : "");
  const pageCount = Math.max(1, Math.ceil(found.length / COMPANIES_PAGE_SIZE));
  const shownPage = Math.min(page, pageCount);
  const shown = found.slice((shownPage - 1) * COMPANIES_PAGE_SIZE, shownPage * COMPANIES_PAGE_SIZE);
  return (
    <div className="flex flex-col gap-3">
      {searchable ? (
        <Input
          type="search"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setPage(1);
          }}
          aria-label={t("search")}
          placeholder={t("search")}
          autoComplete="off"
          data-testid="companies-search"
        />
      ) : null}
      {found.length === 0 ? (
        <p role="status" className="m-0 text-sm text-muted">
          {t(items.length === 0 ? "noneYet" : "noMatch")}
        </p>
      ) : null}
      <ul className="m-0 flex list-none flex-col gap-3 p-0" data-testid="my-companies">
        {shown.map((item) => {
          const role = roleLabelOf(item);
          return (
            <li
              key={item.id}
              data-testid="my-company"
              data-paused={item.paused === true ? "true" : undefined}
              className={cn(
                "flex flex-wrap items-center gap-3 rounded-lg border border-border bg-surface p-4",
                item.paused === true && "bg-surface-2 text-muted",
              )}
            >
              <span
                aria-hidden="true"
                className={cn(
                  "grid size-[30px] shrink-0 place-items-center rounded-md text-xs font-bold",
                  item.paused === true
                    ? "bg-surface-hover text-muted"
                    : "bg-accent text-accent-contrast",
                )}
              >
                {initialsOf(item.name)}
              </span>
              <div className="min-w-0 flex-1 basis-48">
                <span className="flex min-w-0 flex-wrap items-center gap-2">
                  <b className="break-words">{item.name}</b>
                  <KindBadge organization={item} />
                </span>
                {role === null ? null : <div className="text-xs text-muted">{role}</div>}
                {item.suspended === true && item.suspendedReason ? (
                  <div
                    className="mt-1 break-words text-xs text-muted"
                    data-testid="suspended-reason"
                  >
                    {t("suspendedReason", { reason: item.suspendedReason })}
                  </div>
                ) : null}
              </div>
              {item.suspended === true ? (
                <Badge tone="warning">{t("suspended")}</Badge>
              ) : item.onHold === true ? (
                <span className="inline-flex items-center gap-1" data-testid="company-on-hold">
                  <Badge tone="warning">{t("onHold")}</Badge>
                  <InfoTip
                    label={t("onHoldAbout", { name: item.name })}
                    help={t("onHoldHelp", { name: item.name })}
                  />
                </span>
              ) : item.paused === true ? (
                <span className="inline-flex items-center gap-1" data-testid="company-paused">
                  <Badge tone="neutral">{t("paused")}</Badge>
                  <InfoTip
                    label={t("pausedAbout", { name: item.name })}
                    help={
                      item.agencyName
                        ? t("pausedHelpAgency", { agency: item.agencyName })
                        : t("pausedHelp")
                    }
                  />
                </span>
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
      {found.length > COMPANIES_PAGE_SIZE ? (
        <Pagination
          page={shownPage}
          pageCount={pageCount}
          total={found.length}
          size={COMPANIES_PAGE_SIZE}
          sizes={[COMPANIES_PAGE_SIZE]}
          onPageChange={setPage}
          onSizeChange={() => undefined}
        />
      ) : null}
    </div>
  );
}
