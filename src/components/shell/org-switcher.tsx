"use client";

import { Building2, Check, ChevronDown, Layers, MailOpen, Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { useState, useTransition } from "react";
import {
  Button,
  Badge,
  cn,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  Sheet,
  toast,
} from "@/components/ui";
import { useErrorText } from "@/lib/api-error/use-error-text";
import { ClientGroupsMenu, ClientGroupsSheet } from "./client-groups";
import { NewCompanyDialog, SuspendedReason } from "./company-parts";
import { roleLabelOf } from "./role-label";
import type { ShellActions, ShellClientGroup, ShellOrganization } from "./types";

export interface OrgSwitcherProps {
  name: string | null;
  organizations: readonly ShellOrganization[];
  switchOrganization: ShellActions["switchOrganization"];
  createCompany?: ShellActions["createCompany"];
  canCreateCompany?: boolean;
  companyLimitReached?: boolean;
  /** Invitations waiting for the account: with more than 0 the switcher shows a dot and a link to them. */
  pendingInvitations?: number;
  allCompaniesHref?: string | null;
  /** The client spaces of the agencies the person works for: listed apart, under "Clients of {agency}". */
  clientGroups?: readonly ShellClientGroup[];
  enterClient?: ShellActions["enterClient"];
  filled?: boolean;
  /** `sheet`: a bottom sheet (phones). Otherwise a menu under the button. */
  mode?: "menu" | "sheet";
}

/**
 * Company switcher (multi-tenant only): the companies of the person with their role, the current one marked, "New
 * company" when the account may start one (or a notice that it reached the limit) and, for the super admin, a link to
 * all the companies. Switching asks the backend for new tokens. On a phone it opens as a bottom sheet.
 */
export function OrgSwitcher({
  name,
  organizations,
  switchOrganization,
  createCompany,
  canCreateCompany = false,
  companyLimitReached = false,
  pendingInvitations = 0,
  allCompaniesHref = null,
  clientGroups = [],
  enterClient,
  filled = false,
  mode = "menu",
}: OrgSwitcherProps) {
  const t = useTranslations("shell");
  const errors = useErrorText();
  const [pending, startTransition] = useTransition();
  const [sheetOpen, setSheetOpen] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const current = organizations.find((organization) => organization.current);
  const roleLabel = (organization: ShellOrganization): string | null =>
    roleLabelOf(organization, (code) => (t.has(`roles.${code}`) ? t(`roles.${code}`) : null));
  const choose = (id: string) => {
    if (id !== current?.id) startTransition(() => switchOrganization(id));
  };
  const enter = (id: string) => {
    startTransition(async () => {
      const result = await enterClient?.(id);
      if (result?.view !== undefined) toast({ title: errors.text(result.view), tone: "danger" });
    });
  };
  const canStart = canCreateCompany && createCompany !== undefined;
  const pendingText =
    pendingInvitations > 0 ? t("pendingInvitations", { count: pendingInvitations }) : null;
  const trigger = (
    <Button
      variant="secondary"
      aria-label={`${t("organization")}: ${name ?? t("noOrganization")}${pendingText === null ? "" : `. ${pendingText}`}`}
      aria-busy={pending || undefined}
      aria-haspopup="dialog"
      className={cn("relative", filled && "bg-surface-2")}
      {...(mode === "sheet"
        ? {
            onClick: () => {
              setSheetOpen(true);
            },
          }
        : {})}
    >
      <Building2 aria-hidden="true" className="max-sm:hidden" />
      <span className="max-w-32 truncate sm:max-w-44">{name ?? t("noOrganization")}</span>
      <ChevronDown aria-hidden="true" className="!size-4" />
      {pendingText === null ? null : (
        <span
          aria-hidden="true"
          data-testid="invitations-dot"
          className="absolute end-1 top-1 size-2 rounded-full bg-accent ring-2 ring-surface"
        />
      )}
    </Button>
  );
  const limitNotice = companyLimitReached ? (
    <p data-testid="company-limit" className="px-3 py-2 text-[13px] text-muted">
      {t("company.limit")}
    </p>
  ) : null;
  return (
    <>
      {mode === "sheet" ? (
        <>
          {trigger}
          <Sheet
            open={sheetOpen}
            onOpenChange={setSheetOpen}
            side="bottom"
            title={t("organizations")}
          >
            <ul className="m-0 flex list-none flex-col gap-1 p-0">
              {organizations.map((organization) => (
                <li key={organization.id}>
                  <button
                    type="button"
                    aria-current={organization.current ? "true" : undefined}
                    disabled={organization.suspended === true}
                    onClick={() => {
                      setSheetOpen(false);
                      choose(organization.id);
                    }}
                    className={cn(
                      "flex min-h-12 w-full cursor-pointer items-center gap-3 rounded-md px-3 py-2 text-start text-sm transition-colors duration-[var(--duration)] hover:bg-surface-hover active:bg-surface-2 disabled:cursor-not-allowed disabled:opacity-70 disabled:hover:bg-transparent",
                      organization.current && "bg-accent-soft font-semibold",
                    )}
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate">{organization.name}</span>
                      <SuspendedReason organization={organization} />
                    </span>
                    {organization.suspended === true ? (
                      <Badge tone="warning">{t("company.suspended")}</Badge>
                    ) : (
                      <span className="text-xs text-muted">{roleLabel(organization)}</span>
                    )}
                    {organization.current ? (
                      <Check className="size-4 text-accent" aria-hidden="true" />
                    ) : null}
                  </button>
                </li>
              ))}
            </ul>
            <ClientGroupsSheet
              groups={clientGroups}
              onEnter={(id) => {
                setSheetOpen(false);
                enter(id);
              }}
            />
            {pendingInvitations > 0 ? (
              <Link
                href="/account/companies#invitations"
                onClick={() => {
                  setSheetOpen(false);
                }}
                className="flex min-h-12 items-center gap-3 rounded-md px-3 text-sm font-medium no-underline hover:bg-surface-hover"
              >
                <MailOpen className="size-4" aria-hidden="true" />
                <span className="flex-1">{t("company.invitations")}</span>
                <Badge tone="accent">{pendingInvitations}</Badge>
              </Link>
            ) : null}
            {allCompaniesHref === null ? null : (
              <Link
                href={allCompaniesHref}
                onClick={() => {
                  setSheetOpen(false);
                }}
                className="flex min-h-12 items-center gap-3 rounded-md px-3 text-sm font-medium no-underline hover:bg-surface-hover"
              >
                <Layers className="size-4" aria-hidden="true" />
                {t("company.all")}
              </Link>
            )}
            {canStart ? (
              <Button
                variant="secondary"
                onClick={() => {
                  setSheetOpen(false);
                  setDialogOpen(true);
                }}
              >
                <Plus aria-hidden="true" />
                {t("company.new")}
              </Button>
            ) : (
              limitNotice
            )}
          </Sheet>
        </>
      ) : (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>{trigger}</DropdownMenuTrigger>
          <DropdownMenuContent className="min-w-64">
            <DropdownMenuLabel>{t("organizations")}</DropdownMenuLabel>
            <DropdownMenuRadioGroup value={current?.id ?? ""} onValueChange={choose}>
              {organizations.map((organization) => (
                <DropdownMenuRadioItem
                  key={organization.id}
                  value={organization.id}
                  disabled={organization.suspended === true}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate">{organization.name}</span>
                    <SuspendedReason organization={organization} />
                  </span>
                  {organization.suspended === true ? (
                    <Badge tone="warning" className="ms-3">
                      {t("company.suspended")}
                    </Badge>
                  ) : (
                    <span className="ms-3 text-xs text-muted">{roleLabel(organization)}</span>
                  )}
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
            <ClientGroupsMenu groups={clientGroups} onEnter={enter} />
            {pendingInvitations > 0 ? (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild>
                  <Link href="/account/companies#invitations">
                    <MailOpen aria-hidden="true" />
                    <span className="flex-1">{t("company.invitations")}</span>
                    <Badge tone="accent">{pendingInvitations}</Badge>
                  </Link>
                </DropdownMenuItem>
              </>
            ) : null}
            {allCompaniesHref === null && !canStart && !companyLimitReached ? null : (
              <DropdownMenuSeparator />
            )}
            {allCompaniesHref === null ? null : (
              <DropdownMenuItem asChild>
                <Link href={allCompaniesHref}>
                  <Layers aria-hidden="true" />
                  {t("company.all")}
                </Link>
              </DropdownMenuItem>
            )}
            {canStart ? (
              <DropdownMenuItem
                onSelect={() => {
                  setDialogOpen(true);
                }}
              >
                <Plus aria-hidden="true" />
                {t("company.new")}
              </DropdownMenuItem>
            ) : (
              limitNotice
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
      {canStart ? (
        <NewCompanyDialog
          open={dialogOpen}
          onOpenChange={setDialogOpen}
          createCompany={createCompany}
        />
      ) : null}
    </>
  );
}
