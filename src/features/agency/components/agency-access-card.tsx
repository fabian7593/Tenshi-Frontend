"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  ConfirmDialog,
  Field,
  InlineAlert,
  Select,
  toast,
} from "@/components/ui";
import { useErrorText } from "@/lib/api-error/use-error-text";
import { useFieldHelp } from "@/lib/i18n/use-field-help";
import { keepAgencyAction, removeAgencyAction } from "../actions/access";
import type { AgencyAccess } from "../schemas";

/**
 * The decision of the client about the agency that handed the space over: keep it as a collaborator with a role (never
 * the owner), or remove it for good with the agency's name typed. Until the client decides, the agency has no access.
 */
export function AgencyAccessCard({
  access,
  roles,
}: {
  access: AgencyAccess;
  roles: readonly { code: string; name: string }[];
}) {
  const t = useTranslations("agency.decision");
  const errors = useErrorText();
  const help = useFieldHelp("agency.help");
  const router = useRouter();
  const [role, setRole] = useState(access.collaboratorRole ?? roles[0]?.code ?? "");
  const [open, setOpen] = useState(false);
  const [failure, setFailure] = useState<string | undefined>(undefined);
  const [pending, startTransition] = useTransition();
  const roleName =
    roles.find((item) => item.code === access.collaboratorRole)?.name ??
    access.collaboratorRole ??
    "";
  const keep = () => {
    startTransition(async () => {
      const result = await keepAgencyAction(role);
      if (result.ok === true) {
        setFailure(undefined);
        toast({ title: t("kept"), tone: "success" });
        router.refresh();
      } else setFailure(errors.text(result.view));
    });
  };
  const remove = (typed: string) => {
    startTransition(async () => {
      const result = await removeAgencyAction(typed);
      if (result.ok === true) {
        setOpen(false);
        toast({ title: t("removed"), tone: "success" });
        router.refresh();
      } else {
        setFailure(errors.text(result.view));
        setOpen(false);
      }
    });
  };
  return (
    <Card data-testid="agency-access" className="max-w-[560px]">
      <CardHeader>
        <CardTitle>{access.agencyName}</CardTitle>
        <p className="m-0 text-sm text-muted">
          {access.state === "pending"
            ? t("pending", { agency: access.agencyName })
            : t("collaborator", { agency: access.agencyName, role: roleName })}
        </p>
      </CardHeader>
      <CardContent className="flex flex-col gap-5">
        {failure === undefined ? null : <InlineAlert tone="danger">{failure}</InlineAlert>}
        <section className="flex flex-col gap-3" aria-labelledby="agency-keep">
          <h3 id="agency-keep" className="m-0 text-sm font-semibold">
            {t("keepTitle")}
          </h3>
          <p className="m-0 text-sm text-muted">{t("keepBody")}</p>
          <Field label={t("role")} {...help("agencyRole", t("role"))}>
            {(control) => (
              <Select
                id={control.id}
                label={t("role")}
                value={role}
                options={roles.map((item) => ({ value: item.code, label: item.name }))}
                onValueChange={setRole}
              />
            )}
          </Field>
          <Button
            type="button"
            variant="primary"
            className="self-start"
            loading={pending && !open}
            disabled={role === "" || role === access.collaboratorRole}
            onClick={keep}
          >
            {t("keep")}
          </Button>
        </section>
        <section
          className="flex flex-col gap-3 border-t border-border pt-5"
          aria-labelledby="agency-remove"
        >
          <h3 id="agency-remove" className="m-0 text-sm font-semibold text-danger">
            {t("removeTitle")}
          </h3>
          <p className="m-0 text-sm text-muted">{t("removeBody")}</p>
          <Button
            type="button"
            variant="danger"
            className="self-start"
            onClick={() => {
              setOpen(true);
            }}
          >
            {t("remove")}
          </Button>
        </section>
      </CardContent>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title={t("removeDialog", { agency: access.agencyName })}
        description={t("removeBody")}
        confirmLabel={t("confirm")}
        cancelLabel={t("cancel")}
        confirmText={access.agencyName}
        pending={pending}
        onConfirm={remove}
      />
    </Card>
  );
}
