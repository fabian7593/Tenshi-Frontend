"use client";

import { useTranslations } from "next-intl";
import { useErrorText } from "@/lib/api-error/use-error-text";
import { useHelp } from "@/lib/i18n/use-help";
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
} from "@/components/ui";
import { changeRoleAction } from "../actions/users";
import type { RoleOption } from "../dal/users";

/** Changes the role of a user. A refusal of the backend (anti-escalation, level, last admin) appears as it is. */
export function UserRoleCard({
  userId,
  current,
  currentName,
  roles,
  canChange,
}: {
  userId: string;
  current: string;
  /** The name of the role the person has now. */
  currentName: string;
  /** The roles the person may give. */
  roles: readonly RoleOption[];
  /** Without it the card only says which role the person has. */
  canChange: boolean;
}) {
  const t = useTranslations("users");
  const help = useHelp("users.help");
  const errors = useTranslations("users.errors");
  const backendErrors = useErrorText();
  const [role, setRole] = useState(current);
  const [confirming, setConfirming] = useState(false);
  const [message, setMessage] = useState<{ tone: "success" | "danger"; text: string } | null>(null);
  const [pending, startTransition] = useTransition();
  // The role the account has stays in the list, even when the person may not give it
  const has: RoleOption[] = roles.some((item) => item.code === current)
    ? []
    : [
        {
          code: current,
          name: currentName,
          description: "",
          level: 0,
          isDefault: false,
          canGive: false,
        },
      ];
  const options = [...has, ...roles];
  const chosen = options.find((item) => item.code === role);
  const name = chosen?.name ?? currentName;

  const apply = () => {
    startTransition(async () => {
      const result = await changeRoleAction(userId, role);
      setConfirming(false);
      if (result.ok === true)
        setMessage({ tone: "success", text: t("roleChanged", { role: name }) });
      else {
        setRole(current);
        setMessage({
          tone: "danger",
          text: backendErrors.orElse(result.backend, errors(result.error ?? "unavailable")),
        });
      }
    });
  };
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("role.title")}</CardTitle>
        <p className="text-sm text-muted">
          {canChange ? t("role.body") : t("role.has", { role: currentName })}
        </p>
      </CardHeader>
      {!canChange ? null : (
        <CardContent className="flex flex-col gap-4">
          {message === null ? null : <InlineAlert tone={message.tone}>{message.text}</InlineAlert>}
          <Field
            label={t("form.role")}
            {...help("role", t("form.role"))}
            hint={
              chosen === undefined || chosen.description === "" ? undefined : chosen.description
            }
          >
            {(control) => (
              <Select
                id={control.id}
                label={t("form.role")}
                value={role}
                onValueChange={setRole}
                options={options.map((item) => ({ value: item.code, label: item.name }))}
              />
            )}
          </Field>
          <Button
            variant="primary"
            className="self-start"
            disabled={role === current}
            onClick={() => {
              setConfirming(true);
            }}
          >
            {t("role.change")}
          </Button>
          <ConfirmDialog
            open={confirming}
            onOpenChange={setConfirming}
            title={t("role.confirmTitle", { role: name })}
            description={t("role.confirmBody")}
            confirmLabel={t("role.change")}
            cancelLabel={t("cancel")}
            confirmVariant="primary"
            pending={pending}
            onConfirm={apply}
          />
        </CardContent>
      )}
    </Card>
  );
}
