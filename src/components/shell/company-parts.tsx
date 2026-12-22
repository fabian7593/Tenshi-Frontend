"use client";

import { useTranslations } from "next-intl";
import { useActionState } from "react";
import { Badge, Button, Dialog, Field, InlineAlert, Input, submitKeeping } from "@/components/ui";
import { useErrorText } from "@/lib/api-error/use-error-text";
import type { ShellActions, ShellCreateState, ShellOrganization } from "./types";

/**
 * The kind of a company as a small mark next to its name: "Agency", or "Client of {agency}" (the agency only when the
 * backend names it: the people of a client never learn about it). A standard company has no mark: it is the normal case.
 */
export function KindBadge({
  organization,
}: {
  organization: Pick<ShellOrganization, "kind" | "agencyName">;
}) {
  const t = useTranslations("shell.company.kind");
  if (organization.kind === "agency")
    return (
      <Badge tone="violet" className="shrink-0" data-testid="kind-badge" data-kind="agency">
        {t("agency")}
      </Badge>
    );
  if (organization.kind !== "client") return null;
  const agency = organization.agencyName?.trim() ?? "";
  return (
    <Badge
      tone="neutral"
      className="min-w-0 max-w-[11rem]"
      data-testid="kind-badge"
      data-kind="client"
    >
      <span className="truncate">{agency === "" ? t("client") : t("clientOf", { agency })}</span>
    </Badge>
  );
}

/**
 * A client space its agency paused, in a line under its name: why it cannot be entered and who resumes it. In a menu a
 * line is read with the item (an (i) button inside a menu item could not be reached with the keyboard).
 */
export function PausedNote({
  organization,
}: {
  organization: Pick<ShellOrganization, "paused" | "agencyName">;
}) {
  const t = useTranslations("shell.company");
  if (organization.paused !== true) return null;
  const agency = organization.agencyName?.trim() ?? "";
  return (
    <span
      className="mt-0.5 block whitespace-normal break-words text-xs font-normal text-muted"
      data-testid="paused-note"
    >
      {agency === "" ? t("pausedWhy") : t("pausedWhyAgency", { agency })}
    </span>
  );
}

/** The reason a company is suspended, in a line under its name; only the owner gets one from the backend. */
export function SuspendedReason({ organization }: { organization: ShellOrganization }) {
  const t = useTranslations("shell.company");
  if (organization.suspended !== true) return null;
  const reason = organization.suspendedReason;
  if (reason === null || reason === undefined || reason === "") return null;
  return (
    <span className="mt-0.5 block whitespace-normal break-words text-xs font-normal text-muted">
      {t("suspendedReason", { reason })}
    </span>
  );
}

/** A company that cannot be entered now: the platform suspended it, or its agency paused it. */
export const closed = (organization: Pick<ShellOrganization, "suspended" | "paused">): boolean =>
  organization.suspended === true || organization.paused === true;

/**
 * The look of a paused option: grey by its color, at full opacity. The fade of a disabled item would also fade the line
 * that says why it is paused, and that line is there to be read.
 */
export const pausedLook = (option: { paused?: boolean }): string =>
  option.paused === true ? "text-muted data-[disabled]:opacity-100 disabled:opacity-100" : "";

/**
 * The name of a company in the switcher, with its kind mark and, under it, why it cannot be entered. The name is never
 * cut: on a phone there is no tooltip, so a long one takes two lines and the mark goes under it.
 */
export function OrganizationName({ organization }: { organization: ShellOrganization }) {
  return (
    <span className="min-w-0 flex-1">
      <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
        <span className="min-w-0 break-words">{organization.name}</span>
        <KindBadge organization={organization} />
      </span>
      <SuspendedReason organization={organization} />
      <PausedNote organization={organization} />
    </span>
  );
}

/** The right side of a company in the switcher: "Suspended", "Paused" or the role of the person. */
export function OrganizationState({
  organization,
  roleLabel,
}: {
  organization: ShellOrganization;
  roleLabel: (organization: ShellOrganization) => string | null;
}) {
  const t = useTranslations("shell.company");
  if (organization.suspended === true) return <Badge tone="warning">{t("suspended")}</Badge>;
  if (organization.paused === true) return <Badge tone="neutral">{t("paused")}</Badge>;
  return <span className="text-xs text-muted">{roleLabel(organization)}</span>;
}

/** The new-company dialog of the switcher: one field, the same action as the welcome screen. */
export function NewCompanyDialog({
  open,
  onOpenChange,
  createCompany,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  createCompany: NonNullable<ShellActions["createCompany"]>;
}) {
  const t = useTranslations("shell.company");
  const errors = useErrorText();
  const [state, action, pending] = useActionState<ShellCreateState, FormData>(createCompany, {});
  const nameIssue = state.view?.issues?.find((issue) => issue.field === "name");
  const fieldError = nameIssue === undefined ? undefined : errors.issueText(nameIssue, t("name"));
  const notice =
    state.view !== undefined && nameIssue === undefined ? errors.text(state.view) : undefined;
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={t("newTitle")}
      description={t("newBody")}
    >
      <form onSubmit={submitKeeping(action)} className="flex flex-col gap-4" noValidate>
        {notice === undefined ? null : <InlineAlert tone="danger">{notice}</InlineAlert>}
        <Field
          label={t("name")}
          error={fieldError}
          required
          help={t("nameHelp")}
          helpLabel={t("nameHelpLabel")}
          example={t("nameExample")}
          exampleLabel={t("exampleLabel")}
        >
          {(control) => <Input {...control} name="name" autoComplete="organization" />}
        </Field>
        <div className="flex flex-wrap justify-end gap-2">
          <Button
            type="button"
            variant="secondary"
            onClick={() => {
              onOpenChange(false);
            }}
          >
            {t("cancel")}
          </Button>
          <Button type="submit" variant="primary" loading={pending}>
            {t("create")}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
