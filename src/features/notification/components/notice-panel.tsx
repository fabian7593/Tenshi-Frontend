"use client";

import { useTranslations } from "next-intl";
import { useRef, useState, useTransition, type SyntheticEvent } from "react";
import { Badge, Button, Field, InlineAlert, Input, Textarea, toast } from "@/components/ui";
import { languageName } from "@/lib/i18n/languages";
import {
  bodyOfNotice,
  insertToken,
  tokenOf,
  type NoticeState,
  type NoticeText,
} from "../notice-rules";
import { saveVersionAction, type TemplateState } from "../template-actions";
import { trimmed, type TemplateVersion, type VersionTexts } from "../versions";
import { NoticeData, NoticeSample, RestoreNotice } from "./notice-parts";
import { SendTestButton } from "./send-test-button";
import { useTemplateErrors } from "./use-template-errors";

/** The three texts the owner writes, with the name of each one in the contract and its limit. */
const TEXTS = [
  { key: "subject", name: "subject", max: 100, rows: 0, required: true },
  { key: "emailMessage", name: "email_message", max: 800, rows: 4, required: true },
  { key: "notificationMessage", name: "notification_message", max: 800, rows: 2, required: false },
] as const;
const SHOWN = TEXTS.map((text) => text.name);

type Writable = HTMLInputElement | HTMLTextAreaElement;

/**
 * The tab of one language of a notice the platform sends by itself. It says whose text goes out today, lets the owner write
 * the subject, the message and the short text with the data of the notice at hand, shows how it reads with sample data, and
 * takes back the original text. A notice whose text comes from the code of the project has no form, and says why.
 */
export function NoticePanel({
  code,
  version,
  notice,
  texts,
  dirty,
  onTexts,
  onSaved,
  onRestored,
}: {
  code: string;
  version: TemplateVersion;
  notice: NoticeState;
  /** What the person sees: their unsaved text, else the saved one. */
  texts: VersionTexts;
  dirty: boolean;
  onTexts: (texts: VersionTexts) => void;
  onSaved: (texts: VersionTexts) => void;
  onRestored: () => void;
}) {
  const t = useTranslations("notification");
  const [state, setState] = useState<TemplateState | null>(null);
  const [pending, run] = useTransition();
  const { errorOf, top } = useTemplateErrors(state, SHOWN);
  /** The field the person was writing in last: a piece of data goes where its cursor is. */
  const place = useRef<{ key: NoticeText; element: Writable } | null>(null);
  const language = languageName(version.language);
  const sample = (
    <NoticeSample texts={texts} variables={notice.variables} language={version.language} />
  );
  const test = (
    <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <SendTestButton id={version.id} disabled={dirty} />
      <span className="text-[13px] text-muted">{t("notice.test")}</span>
    </span>
  );

  if (!notice.editable)
    return (
      <div className="flex flex-col gap-5" data-testid="notice-fixed">
        <InlineAlert>{t("notice.fixed")}</InlineAlert>
        {sample}
        {test}
      </div>
    );

  const remember = (key: NoticeText) => (event: SyntheticEvent<Writable>) => {
    place.current = { key, element: event.currentTarget };
  };
  const insert = (name: string) => {
    const at = place.current;
    const key = at?.key ?? "emailMessage";
    const element = at?.element;
    // A field keeps its cursor when it loses the focus, so it is read now and not event by event
    const { selectionStart: start, selectionEnd: end } = element ?? {
      selectionStart: null,
      selectionEnd: null,
    };
    const cursor = start === null || end === null ? null : { start, end };
    const next = insertToken(texts[key], tokenOf(name), cursor);
    onTexts({ ...texts, [key]: next.text });
    if (element === undefined) return;
    window.requestAnimationFrame(() => {
      element.focus();
      element.setSelectionRange(next.caret, next.caret);
    });
  };

  return (
    <form
      className="flex flex-col gap-6"
      data-testid="notice-form"
      onSubmit={(event) => {
        event.preventDefault();
        const next = trimmed(texts);
        run(async () => {
          const result = await saveVersionAction(
            { id: version.id, code, language: version.language },
            bodyOfNotice(next),
          );
          setState(result);
          if (!result.ok) return;
          toast({ tone: "success", title: t("versions.saved", { language }) });
          onSaved(next);
        });
      }}
    >
      {notice.customized ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Badge tone="accent" data-testid="notice-customized">
            {t("notice.customized")}
          </Badge>
          <RestoreNotice id={version.id} language={language} onRestored={onRestored} />
        </div>
      ) : (
        <p className="m-0 text-sm text-muted">{t("notice.original")}</p>
      )}
      {top === undefined ? null : <InlineAlert tone="danger">{top}</InlineAlert>}
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
        <div className="flex min-w-0 flex-col gap-5">
          {TEXTS.map(({ key, name, max, rows, required }) => (
            <Field
              key={key}
              label={t(`fields.${name}`)}
              help={t(`help.${name}`)}
              helpLabel={t("helpMore", { field: t(`fields.${name}`) })}
              error={errorOf(name)}
              required={required}
            >
              {(control) => {
                const shared = {
                  ...control,
                  lang: version.language,
                  value: texts[key],
                  maxLength: max,
                  invalid: control["aria-invalid"] === true,
                  onFocus: remember(key),
                  onChange: (event: { target: { value: string } }) => {
                    onTexts({ ...texts, [key]: event.target.value });
                  },
                };
                return rows === 0 ? <Input {...shared} /> : <Textarea {...shared} rows={rows} />;
              }}
            </Field>
          ))}
          <NoticeData variables={notice.variables} onPick={insert} />
        </div>
        {sample}
      </div>
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2.5">
          <Button type="submit" variant="primary" loading={pending} disabled={!dirty}>
            {t("versions.save")}
          </Button>
          {test}
        </div>
        {dirty ? <p className="m-0 text-[13px] text-muted">{t("versions.saveFirst")}</p> : null}
      </div>
    </form>
  );
}
