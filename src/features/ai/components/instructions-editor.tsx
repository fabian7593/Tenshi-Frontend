"use client";

import { useState, useTransition } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { Button, Card, CardContent, Switch, Textarea, toast } from "@/components/ui";
import { useErrorText } from "@/lib/api-error/use-error-text";
import { saveInstructionsAction } from "../actions/sources";
import type { InstructionsScope, InstructionsView } from "../sources-rules";

/** The kind of space the instructions of the company belong to: it names the block. */
export type SpaceKind = "company" | "agency" | "client";

/**
 * The instructions the chat follows (d21): those of the space (the company, the agency or the client workspace),
 * what the agency shares, and my own. Each one says what it adds to every question, because it is read again each
 * time; the backend caps them and asks `ai.instructions` for the space.
 */
export function InstructionsEditor({
  initial,
  kind,
}: {
  initial: InstructionsView;
  kind: SpaceKind;
}) {
  const t = useTranslations("ai.sources.instructions");
  const format = useFormatter();
  const [view, setView] = useState(initial);
  const tokens = (count: number) => format.number(Math.round(count));

  return (
    <Card>
      <CardContent className="flex flex-col gap-5">
        <div className="flex flex-col gap-1">
          <h2 className="m-0 text-base font-semibold">{t("title")}</h2>
          <p className="m-0 text-sm text-muted">
            {t("body", { tokens: tokens(view.tokensPerMessage) })}
          </p>
        </div>
        {view.space === null ? null : view.space.canEdit ? (
          <Block
            scope="space"
            label={t(`space.${kind}`)}
            hint={t(`spaceHint.${kind}`)}
            text={view.space.text}
            maxChars={view.space.maxChars}
            tokens={view.space.tokens}
            shared={view.space.sharedWithClients}
            onSaved={setView}
          />
        ) : (
          <ReadOnly
            label={t(`space.${kind}`)}
            text={view.space.text}
            empty={t("spaceEmpty")}
            note={t("tokensAdded", { tokens: tokens(view.space.tokens) })}
          />
        )}
        {view.agency === null ? null : (
          <ReadOnly
            label={t("agency")}
            text={view.agency.text}
            empty={t("spaceEmpty")}
            note={t("tokensAdded", { tokens: tokens(view.agency.tokens) })}
          />
        )}
        <Block
          scope="person"
          label={t("mine")}
          hint={t("mineHint")}
          text={view.mine.text}
          maxChars={view.mine.maxChars}
          tokens={view.mine.tokens}
          shared={null}
          onSaved={setView}
        />
      </CardContent>
    </Card>
  );
}

function ReadOnly({
  label,
  text,
  empty,
  note,
}: {
  label: string;
  text: string;
  empty: string;
  note: string;
}) {
  return (
    <section className="flex flex-col gap-1.5">
      <h3 className="m-0 text-sm font-medium">{label}</h3>
      <p className="m-0 whitespace-pre-wrap rounded-md border border-border bg-surface-2 p-3 text-sm">
        {text === "" ? <span className="text-muted">{empty}</span> : text}
      </p>
      {text === "" ? null : <p className="m-0 text-xs text-muted">{note}</p>}
    </section>
  );
}

function Block({
  scope,
  label,
  hint,
  text,
  maxChars,
  tokens,
  shared,
  onSaved,
}: {
  scope: InstructionsScope;
  label: string;
  hint: string;
  text: string;
  maxChars: number;
  tokens: number;
  /** An agency only: whether its client workspaces follow them too. */
  shared: boolean | null;
  onSaved: (view: InstructionsView) => void;
}) {
  const t = useTranslations("ai.sources.instructions");
  const format = useFormatter();
  const errors = useErrorText();
  const [draft, setDraft] = useState(text);
  const [share, setShare] = useState(shared === true);
  const [pending, start] = useTransition();
  const id = `instructions-${scope}`;
  const changed = draft.trim() !== text || (shared !== null && share !== shared);
  const tooLong = draft.trim().length > maxChars;

  const save = () => {
    start(async () => {
      const result = await saveInstructionsAction({
        scope,
        text: draft.trim(),
        ...(shared === null ? {} : { shared: share }),
      });
      if (result.ok) {
        onSaved(result.view);
        const saved = scope === "space" ? result.view.space : result.view.mine;
        setDraft(saved?.text ?? "");
        toast({ tone: "success", title: t(draft.trim() === "" ? "removed" : "saved") });
      } else {
        toast({ tone: "danger", title: errors.text(result.error) });
      }
    });
  };

  return (
    <section className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      <p id={`${id}-hint`} className="m-0 text-xs text-muted">
        {hint}
      </p>
      <Textarea
        id={id}
        aria-describedby={`${id}-hint ${id}-count`}
        rows={4}
        value={draft}
        invalid={tooLong}
        placeholder={t(scope === "space" ? "spacePlaceholder" : "minePlaceholder")}
        onChange={(event) => {
          setDraft(event.target.value);
        }}
      />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p id={`${id}-count`} className={`m-0 text-xs ${tooLong ? "text-danger" : "text-muted"}`}>
          {t("count", {
            chars: format.number(draft.trim().length),
            max: format.number(maxChars),
          })}
          {text === ""
            ? null
            : ` · ${t("tokensAdded", { tokens: format.number(Math.round(tokens)) })}`}
        </p>
        <div className="flex flex-wrap items-center gap-3">
          {shared === null ? null : (
            <span className="flex items-center gap-2">
              <span aria-hidden className="text-sm">
                {t("shareWithClients")}
              </span>
              <Switch checked={share} onCheckedChange={setShare} label={t("shareWithClients")} />
            </span>
          )}
          <Button size="sm" onClick={save} disabled={!changed || tooLong || pending}>
            {pending ? t("saving") : t("save")}
          </Button>
        </div>
      </div>
    </section>
  );
}
