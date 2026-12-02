"use client";

import { Building2, ChevronDown } from "lucide-react";
import { useTranslations } from "next-intl";
import { useTransition } from "react";
import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui";
import type { ShellActions, ShellOrganization } from "./types";

/** Organization switcher (multi-tenant only): switching asks the backend for new tokens. */
export function OrgSwitcher({
  name,
  organizations,
  switchOrganization,
  filled = false,
}: {
  name: string | null;
  organizations: readonly ShellOrganization[];
  switchOrganization: ShellActions["switchOrganization"];
  filled?: boolean;
}) {
  const t = useTranslations("shell");
  const [pending, startTransition] = useTransition();
  const current = organizations.find((organization) => organization.current);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant={filled ? "secondary" : "secondary"}
          aria-label={`${t("organization")}: ${name ?? t("noOrganization")}`}
          aria-busy={pending || undefined}
          className={filled ? "bg-surface-2" : undefined}
        >
          <Building2 aria-hidden="true" className="max-sm:hidden" />
          <span className="max-w-32 truncate sm:max-w-44">{name ?? t("noOrganization")}</span>
          <ChevronDown aria-hidden="true" className="!size-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="min-w-60">
        <DropdownMenuLabel>{t("organizations")}</DropdownMenuLabel>
        <DropdownMenuRadioGroup
          value={current?.id ?? ""}
          onValueChange={(id) => {
            if (id !== current?.id) startTransition(() => switchOrganization(id));
          }}
        >
          {organizations.map((organization) => (
            <DropdownMenuRadioItem key={organization.id} value={organization.id}>
              {organization.name}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
