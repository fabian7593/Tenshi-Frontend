"use client";

import { useFormatter, useTranslations } from "next-intl";
import { useErrorText } from "@/lib/api-error/use-error-text";
import { useState, useTransition } from "react";
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  ConfirmDialog,
  toast,
} from "@/components/ui";
import { closeUserSessionsAction } from "../actions/users";
import type { UserSession } from "../dal/users";

/** The sessions of another user: close one or all of them. */
export function UserSessionsCard({
  userId,
  sessions,
  canRevoke,
}: {
  userId: string;
  sessions: readonly UserSession[];
  canRevoke: boolean;
}) {
  const t = useTranslations("users.sessions");
  const errors = useErrorText();
  const format = useFormatter();
  const [target, setTarget] = useState<{ id?: string } | null>(null);
  const [pending, startTransition] = useTransition();
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("title")}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {sessions.length === 0 ? <p className="text-sm text-muted">{t("none")}</p> : null}
        <ul aria-label={t("title")} className="m-0 flex list-none flex-col gap-2 p-0">
          {sessions.map((row) => (
            <li
              key={row.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-md bg-surface-2 p-3.5"
            >
              <div className="flex min-w-0 flex-col">
                <span className="break-words text-sm font-semibold">
                  {row.userAgent === "" ? t("unknown") : row.userAgent}
                </span>
                <span className="text-[13px] text-muted">
                  {row.ip} ·{" "}
                  {format.dateTime(new Date(row.lastActivityAt), {
                    dateStyle: "medium",
                    timeStyle: "short",
                  })}
                </span>
              </div>
              {canRevoke ? (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setTarget({ id: row.id });
                  }}
                >
                  {t("close")}
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
        {canRevoke && sessions.length > 0 ? (
          <Button
            variant="danger"
            className="self-start"
            onClick={() => {
              setTarget({});
            }}
          >
            {t("closeAll")}
          </Button>
        ) : null}
        <ConfirmDialog
          open={target !== null}
          onOpenChange={(open) => {
            if (!open) setTarget(null);
          }}
          title={target?.id === undefined ? t("closeAllTitle") : t("closeTitle")}
          description={t("body")}
          confirmLabel={target?.id === undefined ? t("closeAllConfirm") : t("closeConfirm")}
          cancelLabel={t("cancel")}
          pending={pending}
          onConfirm={() => {
            const id = target?.id;
            startTransition(async () => {
              const result = await closeUserSessionsAction(userId, id);
              setTarget(null);
              toast(
                result.ok === true
                  ? { title: t("closed"), tone: "success" }
                  : { title: errors.orElse(result.backend, t("failed")), tone: "danger" },
              );
            });
          }}
        />
      </CardContent>
    </Card>
  );
}
