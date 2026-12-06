"use client";

import { useTranslations } from "next-intl";
import { useErrorText } from "@/lib/api-error/use-error-text";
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
  roles,
}: {
  userId: string;
  current: string;
  roles: readonly RoleOption[];
}) {
  const t = useTranslations("users");
  const errors = useTranslations("users.errors");
  const backendErrors = useErrorText();
  const [role, setRole] = useState(current);
  const [confirming, setConfirming] = useState(false);
  const [message, setMessage] = useState<{ tone: "success" | "danger"; text: string } | null>(null);
  const [pending, startTransition] = useTransition();
  const name = roles.find((item) => item.code === role)?.name ?? role;

  const apply = () => {
    startTransition(async () => {
      const result = await changeRoleAction(userId, role);
      setConfirming(false);
      if (result.ok === true) setMessage({ tone: "success", text: t("roleChanged") });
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
        <p className="text-sm text-muted">{t("role.body")}</p>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {message === null ? null : <InlineAlert tone={message.tone}>{message.text}</InlineAlert>}
        <Field label={t("form.role")}>
          {(control) => (
            <Select
              id={control.id}
              label={t("form.role")}
              value={role}
              onValueChange={setRole}
              options={roles.map((item) => ({ value: item.code, label: item.name }))}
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
    </Card>
  );
}
