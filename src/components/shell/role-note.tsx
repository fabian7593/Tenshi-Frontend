"use client";

import { useTranslations } from "next-intl";
import { Badge, InfoTip } from "@/components/ui";
import type { ShellRole } from "./types";

/** The keys of the roles every Tenshi app has; any other role was made by the project or by a company. */
const KNOWN = ["super_admin", "admin", "owner", "client"] as const;

/** What the role lets the person do: the description the backend has for it, else the text of the web for its kind. */
export function useRoleHelp(): (role: ShellRole) => string {
  const t = useTranslations("shell.role");
  return (role) => {
    const own = role.description?.trim() ?? "";
    if (own !== "") return own;
    const key = KNOWN.find((item) => item === role.key);
    return t(`help.${key ?? "custom"}`);
  };
}

/** "Owner at Panaderia Luna" or "Role: Admin": one quiet line under the name and the email of the account menu. */
export function RoleLine({ role }: { role: ShellRole }) {
  const t = useTranslations("shell.role");
  const text =
    role.organization === null
      ? t("only", { role: role.name })
      : role.agency === null
        ? t("inCompany", { role: role.name, company: role.organization })
        : t("inClient", { role: role.name, company: role.organization, agency: role.agency });
  return (
    <span className="break-words text-xs font-normal text-muted" data-testid="role-line">
      {text}
    </span>
  );
}

/** The role of the person, its name in a badge and what it lets them do in a tip (hover, focus or tap). */
export function RoleSummary({ role, note }: { role: ShellRole; note?: string }) {
  const t = useTranslations("shell.role");
  const help = useRoleHelp();
  return (
    <div className="flex flex-col gap-2" data-testid="role-summary">
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone="violet">{role.name}</Badge>
        <InfoTip label={t("about", { role: role.name })} help={help(role)} />
        {role.organization === null ? null : (
          <span className="text-sm text-muted">
            {role.agency === null
              ? t("at", { company: role.organization })
              : t("atClient", { company: role.organization, agency: role.agency })}
          </span>
        )}
      </div>
      <p className="m-0 text-sm text-muted">
        {note ?? (role.organization === null ? t("whoChanges") : t("whoChangesCompany"))}
      </p>
    </div>
  );
}
