"use client";

import { useState, useTransition } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { Button, Card, CardContent, InfoTip, Switch, Textarea, toast } from "@/components/ui";
import { useErrorText } from "@/lib/api-error/use-error-text";
import { useHelp } from "@/lib/i18n/use-help";
import { saveInstructionsAction } from "../actions/sources";
import type { InstructionsScope, InstructionsView } from "../sources-rules";

/** The kind of space the instructions of the company belong to: it names the block. */
export type SpaceKind = "company" | "agency" | "client";

/**
 * The instructions the chat follows (d21): those of the space (the company, the agency or the client workspace),
 * what the agency shares, and my own. They are read again with every question; the backend caps them and asks `ai.instructions` for the space.
 */
export function InstructionsEditor({
  initial,
  kind,
  single = false,
}: {
  initial: InstructionsView;
  kind: SpaceKind;
  /** A SaaS without companies: there is no "in every company" to say. */
  single?: boolean;
}) {
  const t = useTranslations("ai.sources.instructions");
  const [view, setView] = useState(initial);

  return (
    <Card>
      <CardContent className="flex flex-col gap-5">
        <div className="flex flex-col gap-1">
          <h2 className="m-0 text-base font-semibold">{t("title")}</h2>
          <p className="m-0 text-sm text-muted">{t("body")}</p>
        </div>
        {view.space === null ? null : view.space.canEdit ? (
          <Block
            scope="space"
            label={t(`space.${kind}`)}
            hint={t(`spaceHint.${kind}`)}
            text={view.space.text}
            maxChars={view.space.maxChars}
            shared={view.space.sharedWithClients}
            onSaved={setView}
          />
        ) : (
          <ReadOnly label={t(`space.${kind}`)} text={view.space.text} empty={t("spaceEmpty")} />
        )}
        {view.agency === null ? null : (
          <ReadOnly label={t("agency")} text={view.agency.text} empty={t("spaceEmpty")} />
        )}
        <Block
          scope="person"
          label={t("mine")}
          hint={t(single ? "mineHintSingle" : "mineHint")}
          text={view.mine.text}
          maxChars={view.mine.maxChars}
          shared={null}
          onSaved={setView}
        />
      </CardContent>
    </Card>
  );
}

function ReadOnly({ label, text, empty }: { label: string; text: string; empty: string }) {
  return (
    <section className="flex flex-col gap-1.5">
      <h3 className="m-0 text-sm font-medium">{label}</h3>
      <p className="m-0 whitespace-pre-wrap rounded-md border border-border bg-surface-2 p-3 text-sm">
        {text === "" ? <span className="text-muted">{empty}</span> : text}
      </p>
    </section>
  );
}

function Block({
  scope,
  label,
  hint,
  text,
  maxChars,
  shared,
  onSaved,
}: {
  scope: InstructionsScope;
  label: string;
  hint: string;
  text: string;
  maxChars: number;
  /** An agency only: whether its client workspaces follow them too. */
  shared: boolean | null;
  onSaved: (view: InstructionsView) => void;
}) {
  const t = useTranslations("ai.sources.instructions");
  const format = useFormatter();
  const errors = useErrorText();
  const help = useHelp("ai.help");
  const [draft, setDraft] = useState(text);
  const [share, setShare] = useState(shared === true);
  const [pending, start] = useTransition();
  const id = `instructions-${scope}`;
  const { helpLabel, ...tip } = help(
    scope === "space" ? "spaceInstructions" : "myInstructions",
    label,
  );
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
      <span className="flex items-center gap-1.5">
        <label htmlFor={id} className="text-sm font-medium">
          {label}
        </label>
        <InfoTip label={helpLabel} {...tip} />
      </span>
      <p id={`${id}-hint`} className="m-0 text-xs text-muted">
        {hint}
      </p>
      <Textarea
        id={id}
        aria-describedby={`${id}-hint ${id}-count`}
        rows={4}
        value={draft}
        invalid={tooLong}
        placeholder={t(
          scope === "person"
            ? "minePlaceholder"
            : shared === null
              ? "spacePlaceholder"
              : "agencyPlaceholder",
        )}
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
