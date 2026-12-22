"use client";

import { Building2, ChevronDown, Layers, MailOpen, Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "@/components/ui/link";
import { useState, useTransition } from "react";
import {
  Button,
  Badge,
  cn,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  Sheet,
  toast,
} from "@/components/ui";
import { useErrorText } from "@/lib/api-error/use-error-text";
import { NewCompanyDialog } from "./company-parts";
import { OrgMenuList, OrgSheetList } from "./org-switcher-lists";
import { roleLabelOf } from "./role-label";
import { useSpaceText } from "./space-line";
import type { ShellActions, ShellClientGroup, ShellOrganization } from "./types";
import type { WorkSpace } from "@/lib/session";

export interface OrgSwitcherProps {
  name: string | null;
  /** Where the person is without a company: the team of the platform reads «The platform», not «No company». */
  space?: WorkSpace | null;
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
  space = null,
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
  const spaceText = useSpaceText();
  const shown = name ?? (space === null ? t("noOrganization") : spaceText(space).name);
  const [pending, startTransition] = useTransition();
  const [sheetOpen, setSheetOpen] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const current = organizations.find((organization) => organization.current);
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
      aria-label={`${t("organization")}: ${shown}${pendingText === null ? "" : `. ${pendingText}`}`}
      aria-busy={pending || undefined}
      aria-haspopup="dialog"
      title={shown}
      // It gives way to the credits and the bell on a narrow phone: the name is cut there and whole in the line under it
      className={cn(
        "relative min-w-0 max-w-full max-sm:gap-1.5 max-sm:px-2.5",
        filled && "bg-surface-2",
      )}
      {...(mode === "sheet"
        ? {
            onClick: () => {
              setSheetOpen(true);
            },
          }
        : {})}
    >
      <Building2 aria-hidden="true" className="max-sm:hidden" />
      <span className="min-w-0 max-w-32 truncate sm:max-w-56">{shown}</span>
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
            <OrgSheetList
              organizations={organizations}
              clientGroups={clientGroups}
              roleLabel={roleLabelOf}
              onChoose={(id) => {
                setSheetOpen(false);
                choose(id);
              }}
              onEnterClient={(id) => {
                setSheetOpen(false);
                enter(id);
              }}
              onNavigate={() => {
                setSheetOpen(false);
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
        <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
          <DropdownMenuTrigger asChild>{trigger}</DropdownMenuTrigger>
          <DropdownMenuContent className="w-max min-w-64 max-w-[min(26rem,calc(100vw-1.5rem))]">
            <OrgMenuList
              organizations={organizations}
              clientGroups={clientGroups}
              roleLabel={roleLabelOf}
              onChoose={(id) => {
                setMenuOpen(false);
                choose(id);
              }}
              onEnterClient={(id) => {
                setMenuOpen(false);
                enter(id);
              }}
            />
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
