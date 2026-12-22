"use client";

import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { Button, CopyField, DatePicker, Dialog, Field, InlineAlert, Input } from "@/components/ui";
import { issuesOf, type ErrorView } from "@/lib/api-error";
import { useErrorText } from "@/lib/api-error/use-error-text";
import { createTokenAction } from "../actions/mcp";
import { defaultEndDay, endDayLimits, expiresAtOf } from "../rules";
import { PasteBlocks } from "./paste-blocks";

/**
 * A new key, in two steps: its name and the day it ends, then the key itself, shown once, with what to paste into each
 * assistant. The second step must be closed with its button, so the key is not lost by a click outside.
 */
export function NewKeyDialog({
  open,
  onClose,
  url,
  tokenDays,
  maxTokens,
}: {
  open: boolean;
  onClose: (made: boolean) => void;
  url: string;
  tokenDays: number;
  maxTokens: number;
}) {
  const t = useTranslations("mcp.newKey");
  const help = useTranslations("mcp");
  const errors = useErrorText();
  const [name, setName] = useState("");
  const [day, setDay] = useState(() => defaultEndDay(new Date(), tokenDays));
  const [shown, setShown] = useState(false);
  const [failure, setFailure] = useState<ErrorView | null>(null);
  const [secret, setSecret] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const limits = endDayLimits(new Date(), tokenDays);
  const nameIssue = name.trim() === "" ? t("nameMissing") : null;
  const dayIssue =
    expiresAtOf(day, new Date(), tokenDays) === null ? t("dayWrong", { days: tokenDays }) : null;

  const close = (made: boolean) => {
    setName("");
    setDay(defaultEndDay(new Date(), tokenDays));
    setShown(false);
    setFailure(null);
    setSecret(null);
    onClose(made);
  };

  const submit = () => {
    setShown(true);
    const expires = expiresAtOf(day, new Date(), tokenDays);
    if (nameIssue !== null || expires === null) return;
    startTransition(async () => {
      const answer = await createTokenAction({ name: name.trim(), expires_at: expires });
      if (answer.ok === true) {
        setFailure(null);
        setSecret(answer.value.secret);
      } else {
        setFailure(answer.view);
      }
    });
  };

  /** The refusals a person can do something about, in their words. */
  const failureText = (view: ErrorView): string => {
    if (view.kind === "forbidden") return t("companyOff");
    if (view.kind === "refused" && view.issues === undefined)
      return t("tooMany", { max: maxTokens });
    return errors.text(view);
  };
  const serverIssue = (field: string) => {
    const [first] = issuesOf(failure ?? undefined, field);
    return first === undefined ? undefined : errors.issueText(first);
  };

  if (secret !== null) {
    return (
      <Dialog
        open={open}
        mustChoose
        title={t("doneTitle")}
        description={t("doneBody")}
        className="max-w-2xl"
        footer={
          <Button
            variant="primary"
            onClick={() => {
              close(true);
            }}
            data-testid="mcp-key-done"
          >
            {t("done")}
          </Button>
        }
      >
        <InlineAlert tone="warning">{t("onlyNow")}</InlineAlert>
        <Field
          label={t("key")}
          help={t("keyHelp")}
          helpLabel={help("moreAbout", { field: t("key") })}
        >
          {(control) => (
            <CopyField
              {...control}
              value={secret}
              copyLabel={t("copy")}
              copiedLabel={t("copied")}
            />
          )}
        </Field>
        <PasteBlocks url={url} token={secret} />
      </Dialog>
    );
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(value) => {
        if (!value) close(false);
      }}
      title={t("title")}
      description={t("body")}
      footer={
        <>
          <Button
            variant="secondary"
            onClick={() => {
              close(false);
            }}
          >
            {t("cancel")}
          </Button>
          <Button variant="primary" loading={pending} onClick={submit} data-testid="mcp-key-create">
            {t("create")}
          </Button>
        </>
      }
    >
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <Field
          label={t("name")}
          required
          help={t("nameHelp")}
          example={t("nameExample")}
          helpLabel={help("moreAbout", { field: t("name") })}
          exampleLabel={help("example")}
          error={shown && nameIssue !== null ? nameIssue : serverIssue("name")}
        >
          {(control) => (
            <Input
              {...control}
              value={name}
              maxLength={100}
              autoComplete="off"
              onChange={(event) => {
                setName(event.target.value);
              }}
            />
          )}
        </Field>
        <Field
          label={t("ends")}
          required
          help={t("endsHelp", { days: tokenDays })}
          example={t("endsExample")}
          helpLabel={help("moreAbout", { field: t("ends") })}
          exampleLabel={help("example")}
          error={shown && dayIssue !== null ? dayIssue : serverIssue("expires_at")}
        >
          {(control) => (
            <DatePicker
              {...control}
              value={day}
              min={limits.min}
              max={limits.max}
              onValueChange={setDay}
              invalid={shown && dayIssue !== null}
            />
          )}
        </Field>
        {failure === null || failure.issues !== undefined ? null : (
          <InlineAlert tone="danger">{failureText(failure)}</InlineAlert>
        )}
      </form>
    </Dialog>
  );
}
