"use client";

import { Check, Search, Layers } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "@/components/ui/link";
import { useEffect, useRef, useState, type KeyboardEvent, type RefObject } from "react";
import {
  cn,
  DropdownMenuLabel,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
} from "@/components/ui";
import { filterByName } from "@/lib/text-search";
import { ClientGroupsMenu, ClientGroupsSheet } from "./client-groups";
import { closed, OrganizationName, OrganizationState, pausedLook } from "./company-parts";
import type { ShellClientGroup, ShellOrganization } from "./types";

/** From this many options (companies plus client spaces) the switcher shows a search field. */
export const SWITCHER_SEARCH_MIN = 7;

/** Where "See all companies" goes: the full list of the person, with search and pages. */
export const ALL_MY_COMPANIES_HREF = "/account/companies";

/** The number of options the switcher lists: the companies and the client spaces of every agency. */
export function optionCount(
  organizations: readonly ShellOrganization[],
  groups: readonly ShellClientGroup[],
): number {
  return groups.reduce((sum, group) => sum + group.items.length, organizations.length);
}

/** The companies and client spaces that hold the query (a group with no client left is dropped). */
export function filterOptions(
  organizations: readonly ShellOrganization[],
  groups: readonly ShellClientGroup[],
  query: string,
) {
  return {
    organizations: filterByName(organizations, query),
    groups: groups
      .map((group) => ({ ...group, items: filterByName(group.items, query) }))
      .filter((group) => group.items.length > 0),
  };
}

/** Enter on the search field: the first result that can be entered (a company first, else a client space). */
function pickFirst(
  shown: ReturnType<typeof filterOptions>,
  onChoose: (id: string) => void,
  onEnterClient: (id: string) => void,
): void {
  const first = shown.organizations[0] ?? null;
  const firstClient = shown.groups[0]?.items[0] ?? null;
  if (first !== null && !closed(first)) onChoose(first.id);
  else if (first === null && firstClient !== null && !closed(firstClient))
    onEnterClient(firstClient.id);
}

interface SwitcherListProps {
  organizations: readonly ShellOrganization[];
  clientGroups: readonly ShellClientGroup[];
  roleLabel: (organization: ShellOrganization) => string | null;
  onChoose: (organizationId: string) => void;
  onEnterClient: (clientId: string) => void;
  /** Closes the switcher before going to "See all companies" (the phone sheet). */
  onNavigate?: () => void;
}

/**
 * The search field of the switcher. Typing filters; Down goes to the first result; Enter picks the first one; Esc
 * closes the menu (the keys that a menu would take for its own type-ahead stay in the field).
 */
function SearchField({
  query,
  onQueryChange,
  onPickFirst,
  inputRef,
  listRef,
}: {
  query: string;
  onQueryChange: (value: string) => void;
  onPickFirst: () => void;
  inputRef?: RefObject<HTMLInputElement | null>;
  listRef: RefObject<HTMLDivElement | null>;
}) {
  const t = useTranslations("shell.company");
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Escape" || event.key === "Tab") return;
    event.stopPropagation();
    if (event.key === "Enter") {
      event.preventDefault();
      onPickFirst();
    } else if (event.key === "ArrowDown") {
      event.preventDefault();
      listRef.current
        ?.querySelector<HTMLElement>("button:not(:disabled), [role^='menuitem']")
        ?.focus();
    }
  };
  return (
    <div className="relative px-1 pb-1">
      <Search
        aria-hidden="true"
        className="pointer-events-none absolute start-3.5 top-1/2 size-4 -translate-y-[60%] text-muted"
      />
      <input
        ref={inputRef}
        type="search"
        value={query}
        onChange={(event) => {
          onQueryChange(event.target.value);
        }}
        onKeyDown={onKeyDown}
        aria-label={t("search")}
        placeholder={t("search")}
        autoComplete="off"
        spellCheck={false}
        data-testid="switcher-search"
        className="h-10 w-full min-w-0 rounded-md border border-border bg-surface-2 ps-9 pe-3 text-sm text-text placeholder:text-muted/80 hover:border-accent"
      />
    </div>
  );
}

function NoMatch() {
  const t = useTranslations("shell.company");
  return (
    <p role="status" data-testid="switcher-empty" className="px-3 py-3 text-[13px] text-muted">
      {t("noMatch")}
    </p>
  );
}

/** The companies and the client spaces in the menu of a computer, with the search from 7 options up. */
export function OrgMenuList({
  organizations,
  clientGroups,
  roleLabel,
  onChoose,
  onEnterClient,
}: SwitcherListProps) {
  const t = useTranslations("shell");
  const [query, setQuery] = useState("");
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const searchable = optionCount(organizations, clientGroups) >= SWITCHER_SEARCH_MIN;
  useEffect(() => {
    // A menu focuses itself when it opens; with a search field the cursor goes there, a moment after
    if (!searchable) return;
    const timer = setTimeout(() => {
      inputRef.current?.focus();
    }, 0);
    return () => {
      clearTimeout(timer);
    };
  }, [searchable]);
  const shown = filterOptions(organizations, clientGroups, searchable ? query : "");
  const current = organizations.find((organization) => organization.current);
  return (
    <>
      <DropdownMenuLabel>{t("organizations")}</DropdownMenuLabel>
      {searchable ? (
        <SearchField
          query={query}
          onQueryChange={setQuery}
          onPickFirst={() => {
            pickFirst(shown, onChoose, onEnterClient);
          }}
          inputRef={inputRef}
          listRef={listRef}
        />
      ) : null}
      <div ref={listRef} className="max-h-[min(24rem,60vh)] overflow-y-auto overflow-x-hidden">
        <DropdownMenuRadioGroup value={current?.id ?? ""} onValueChange={onChoose}>
          {shown.organizations.map((organization) => (
            <DropdownMenuRadioItem
              key={organization.id}
              value={organization.id}
              disabled={closed(organization)}
              className={pausedLook(organization)}
            >
              <OrganizationName organization={organization} />
              <span className="ms-3 shrink-0">
                <OrganizationState organization={organization} roleLabel={roleLabel} />
              </span>
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
        <ClientGroupsMenu groups={shown.groups} onEnter={onEnterClient} />
      </div>
      {searchable && shown.organizations.length === 0 && shown.groups.length === 0 ? (
        <NoMatch />
      ) : null}
      {searchable ? (
        <>
          <DropdownMenuSeparator />
          <DropdownMenuItem asChild>
            <Link href={ALL_MY_COMPANIES_HREF}>
              <Layers aria-hidden="true" />
              {t("company.seeAll")}
            </Link>
          </DropdownMenuItem>
        </>
      ) : null}
    </>
  );
}

/** The same list in the bottom sheet of a phone. */
export function OrgSheetList({
  organizations,
  clientGroups,
  roleLabel,
  onChoose,
  onEnterClient,
  onNavigate,
}: SwitcherListProps) {
  const t = useTranslations("shell");
  const [query, setQuery] = useState("");
  const listRef = useRef<HTMLDivElement>(null);
  const searchable = optionCount(organizations, clientGroups) >= SWITCHER_SEARCH_MIN;
  const shown = filterOptions(organizations, clientGroups, searchable ? query : "");
  return (
    <>
      {searchable ? (
        <SearchField
          query={query}
          onQueryChange={setQuery}
          onPickFirst={() => {
            pickFirst(shown, onChoose, onEnterClient);
          }}
          listRef={listRef}
        />
      ) : null}
      <div ref={listRef}>
        <ul className="m-0 flex list-none flex-col gap-1 p-0">
          {shown.organizations.map((organization) => (
            <li key={organization.id}>
              <button
                type="button"
                aria-current={organization.current ? "true" : undefined}
                disabled={closed(organization)}
                onClick={() => {
                  onChoose(organization.id);
                }}
                className={cn(
                  "flex min-h-12 w-full cursor-pointer items-center gap-3 rounded-md px-3 py-2 text-start text-sm transition-colors duration-[var(--duration)] hover:bg-surface-hover active:bg-surface-2 disabled:cursor-not-allowed disabled:opacity-70 disabled:hover:bg-transparent",
                  organization.current && "bg-accent-soft font-semibold",
                  pausedLook(organization),
                )}
              >
                <OrganizationName organization={organization} />
                <OrganizationState organization={organization} roleLabel={roleLabel} />
                {organization.current ? (
                  <Check className="size-4 text-accent" aria-hidden="true" />
                ) : null}
              </button>
            </li>
          ))}
        </ul>
        <ClientGroupsSheet groups={shown.groups} onEnter={onEnterClient} />
      </div>
      {searchable && shown.organizations.length === 0 && shown.groups.length === 0 ? (
        <NoMatch />
      ) : null}
      {searchable ? (
        <Link
          href={ALL_MY_COMPANIES_HREF}
          onClick={onNavigate}
          className="flex min-h-12 items-center gap-3 rounded-md px-3 text-sm font-medium no-underline hover:bg-surface-hover"
        >
          <Layers className="size-4" aria-hidden="true" />
          {t("company.seeAll")}
        </Link>
      ) : null}
    </>
  );
}
