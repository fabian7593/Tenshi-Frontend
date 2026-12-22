"use client";

import { Monitor } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { Badge, Button, ConfirmDialog, EmptyState, toast } from "@/components/ui";
import { useErrorText } from "@/lib/api-error/use-error-text";
import { closeOtherSessionsAction, closeSessionAction } from "../actions/sessions";
import type { SessionRow } from "../dal/security";
import { SectionCard } from "./section-card";

type Target = { kind: "one"; id: string } | { kind: "others" } | null;

/** The sessions of the user: the current one is marked; closing another removes it at once. */
export function SessionsList({
  rows,
  maxPerUser = 0,
}: {
  rows: readonly SessionRow[];
  /** `sessions.max_per_user` of `/me/context`: 0 is no limit. */
  maxPerUser?: number;
}) {
  const t = useTranslations("account.sessions");
  const status = useTranslations("account.status");
  const errors = useErrorText();
  const format = useFormatter();
  const [target, setTarget] = useState<Target>(null);
  const [pending, startTransition] = useTransition();
  const others = rows.filter((row) => !row.current);

  const confirm = () => {
    if (target === null) return;
    startTransition(async () => {
      const result =
        target.kind === "one"
          ? await closeSessionAction(target.id)
          : await closeOtherSessionsAction();
      setTarget(null);
      if (result.ok === true) toast({ title: t("closed"), tone: "success" });
      else
        toast({
          title:
            result.backend === undefined
              ? status(result.error ?? "unavailable")
              : errors.text(result.backend),
          tone: "danger",
        });
    });
  };
  const when = (iso: string) =>
    format.dateTime(new Date(iso), { dateStyle: "medium", timeStyle: "short" });

  /** How they came in, in words: with the password, with Google... */
  const how = (row: SessionRow) =>
    row.provider !== null
      ? t("with", { provider: row.provider.charAt(0).toUpperCase() + row.provider.slice(1) })
      : t.has(`methods.${row.method}`)
        ? t(`methods.${row.method}`)
        : "";

  return (
    <SectionCard title={t("title")} description={t("description")}>
      {maxPerUser > 0 ? (
        <p className="text-sm text-muted" data-testid="session-limit">
          {maxPerUser === 1 ? t("limitOne") : t("limitMany", { count: maxPerUser })}
        </p>
      ) : null}
      {rows.length === 0 ? (
        <EmptyState icon={Monitor} title={t("none")} />
      ) : (
        <ul aria-label={t("title")} className="m-0 flex list-none flex-col gap-3 p-0">
          {rows.map((row) => (
            <li
              key={row.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-border bg-surface-2 p-4"
            >
              <div className="flex min-w-0 flex-col gap-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="break-words font-semibold">
                    {row.userAgent === "" ? t("unknownDevice") : row.userAgent}
                  </span>
                  {row.current ? <Badge tone="accent">{t("current")}</Badge> : null}
                </div>
                <span className="text-[13px] text-muted">
                  {[how(row), row.ip].filter((part) => part !== "").join(" · ")}
                </span>
                <span className="text-[13px] text-muted">
                  {t("lastActivity", { when: when(row.lastActivityAt) })}
                </span>
              </div>
              {row.current ? null : (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setTarget({ kind: "one", id: row.id });
                  }}
                >
                  {t("close")}
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
      {others.length > 0 ? (
        <Button
          variant="danger"
          className="self-start"
          onClick={() => {
            setTarget({ kind: "others" });
          }}
        >
          {t("closeOthers")}
        </Button>
      ) : null}
      <ConfirmDialog
        open={target !== null}
        onOpenChange={(open) => {
          if (!open) setTarget(null);
        }}
        title={target?.kind === "others" ? t("closeOthersTitle") : t("closeTitle")}
        description={target?.kind === "others" ? t("closeOthersBody") : t("closeBody")}
        confirmLabel={target?.kind === "others" ? t("closeOthersConfirm") : t("closeConfirm")}
        cancelLabel={t("cancel")}
        pending={pending}
        onConfirm={confirm}
      />
    </SectionCard>
  );
}
