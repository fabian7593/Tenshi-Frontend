"use client";

import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { Button, ConfirmDialog, toast } from "@/components/ui";
import {
  splitVariables,
  tokenOf,
  withSample,
  type NoticeTexts,
  type NoticeVariable,
} from "../notice-rules";
import { restoreVersionAction, type TemplateState } from "../template-actions";
import { useTemplateErrors } from "./use-template-errors";

/** The data a text may carry: each one is a button that writes it where the person was, with what would be read there. */
export function NoticeData({
  variables,
  onPick,
}: {
  variables: readonly NoticeVariable[];
  onPick: (name: string) => void;
}) {
  const t = useTranslations("notification.notice");
  const { data, whole } = splitVariables(variables);
  const button = (name: string) => (
    <Button
      key={name}
      type="button"
      size="sm"
      variant="secondary"
      className="font-mono"
      aria-label={t("insert", { name: tokenOf(name) })}
      onClick={() => {
        onPick(name);
      }}
    >
      {tokenOf(name)}
    </Button>
  );
  return (
    <section className="flex flex-col gap-3 text-sm" data-testid="notice-data">
      <div className="flex flex-col gap-1">
        <h2 className="m-0 text-sm font-semibold">{t("dataTitle")}</h2>
        <p className="m-0 text-[13px] text-muted">{t("dataHint")}</p>
      </div>
      {data.length === 0 ? null : (
        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {data.map((item) => (
            <li key={item.name} className="flex flex-wrap items-center gap-x-3 gap-y-1">
              {button(item.name)}
              <span className="min-w-0 text-muted">{item.example}</span>
            </li>
          ))}
        </ul>
      )}
      {whole.length === 0 ? null : (
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap gap-2">{whole.map((item) => button(item.name))}</div>
          <p className="m-0 text-[13px] text-muted">{t("wholeTexts")}</p>
        </div>
      )}
    </section>
  );
}

/** How the notice reads: its texts with the sample data in place. */
export function NoticeSample({
  texts,
  variables,
  language,
}: {
  texts: NoticeTexts;
  variables: readonly NoticeVariable[];
  language: string;
}) {
  const t = useTranslations("notification");
  const parts = [
    { name: "email", title: texts.subject, body: texts.emailMessage },
    { name: "app", title: null, body: texts.notificationMessage },
  ].filter((part) => part.body.trim() !== "" || (part.title ?? "").trim() !== "");
  return (
    <section
      className="flex h-fit min-w-0 flex-col gap-4 rounded-lg border border-border bg-surface-2 p-4 text-sm"
      data-testid="notice-sample"
    >
      <h2 className="m-0 text-sm font-semibold">{t("notice.sampleTitle")}</h2>
      {parts.map((part) => (
        <div key={part.name} className="flex flex-col gap-1">
          <span className="text-xs text-muted">{t(`notice.sample.${part.name}`)}</span>
          {part.title === null ? null : (
            <strong lang={language} className="break-words font-semibold">
              {withSample(part.title, variables)}
            </strong>
          )}
          <p lang={language} className="m-0 whitespace-pre-wrap break-words">
            {withSample(part.body, variables)}
          </p>
        </div>
      ))}
    </section>
  );
}

/** "Back to the original text": asks first, because the text of the owner in this language is lost. */
export function RestoreNotice({
  id,
  language,
  onRestored,
}: {
  /** The version that goes back. */
  id: string;
  /** Its language, in its own words ("Español"). */
  language: string;
  onRestored: () => void;
}) {
  const t = useTranslations("notification");
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<TemplateState | null>(null);
  const [pending, start] = useTransition();
  const { top } = useTemplateErrors(state, []);
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setState(null);
      }}
      trigger={
        <Button type="button" variant="secondary" size="sm">
          {t("notice.restore")}
        </Button>
      }
      title={t("notice.restoreTitle", { language })}
      description={t("notice.restoreBody")}
      confirmLabel={t("notice.restoreConfirm")}
      cancelLabel={t("versions.cancel")}
      pending={pending}
      error={top}
      onConfirm={() => {
        start(async () => {
          const result = await restoreVersionAction(id);
          if (!result.ok) {
            setState(result);
            return;
          }
          setOpen(false);
          toast({ tone: "success", title: t("notice.restored", { language }) });
          onRestored();
        });
      }}
    />
  );
}
