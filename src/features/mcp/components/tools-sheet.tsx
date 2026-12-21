"use client";

import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import {
  Accordion,
  Badge,
  Button,
  Checkbox,
  InfoTip,
  InlineAlert,
  Sheet,
  Switch,
} from "@/components/ui";
import type { ErrorView } from "@/lib/api-error";
import { useErrorText } from "@/lib/api-error/use-error-text";
import { chooseToolsAction } from "../actions/mcp";
import { choicesOf, toolsBodyOf, type ServerView, type ToolChoice } from "../rules";

/** One tool of the choice. */
function ToolRow({
  choice,
  onChange,
}: {
  choice: ToolChoice;
  onChange: (next: ToolChoice) => void;
}) {
  const t = useTranslations("mcp.choose");
  const help = useTranslations("mcp");
  const refused = choice.refused !== null;
  return (
    <li
      className="flex flex-col gap-2 rounded-md border border-border bg-surface-2 p-3"
      data-testid={`mcp-tool-${choice.name}`}
    >
      <Checkbox
        checked={choice.allowed}
        disabled={refused}
        onChange={(event) => {
          onChange({ ...choice, allowed: event.target.checked });
        }}
        label={
          <span className="flex flex-wrap items-center gap-2">
            {choice.name}
            {choice.gone ? <Badge tone="warning">{t("gone")}</Badge> : null}
            {refused ? <Badge tone="danger">{t("blocked")}</Badge> : null}
          </span>
        }
        hint={choice.description ?? t("noDescription")}
      />
      {refused ? (
        <>
          <p className="text-[13px] text-muted">{t("blockedWhy")}</p>
          <Accordion
            headingLevel={3}
            items={[
              {
                value: "technical",
                title: t("technical"),
                content: <p className="text-[13px] text-muted">{choice.refused}</p>,
              },
            ]}
          />
        </>
      ) : null}
      {choice.allowed && !refused ? (
        <div className="flex items-center justify-between gap-3 ps-8">
          <span className="flex items-center gap-1.5 text-sm">
            {t("approval")}
            <InfoTip label={help("moreAbout", { field: t("approval") })} help={t("approvalHelp")} />
          </span>
          <Switch
            checked={choice.approval}
            label={t("approvalOf", { tool: choice.name })}
            onCheckedChange={(value) => {
              onChange({ ...choice, approval: value });
            }}
          />
        </div>
      ) : null}
    </li>
  );
}

/**
 * Which tools of a server the agents of the app may call, among the ones it offered at its last check, and which of them
 * ask a person before each call (a tool that changes something outside should). Nothing else of the server reaches them.
 */
export function ToolsSheet({
  server,
  onClose,
  onSaved,
}: {
  server: ServerView;
  onClose: () => void;
  onSaved: (server: ServerView) => void;
}) {
  const t = useTranslations("mcp.choose");
  const errors = useErrorText();
  const [choices, setChoices] = useState(() => choicesOf(server));
  const [failure, setFailure] = useState<ErrorView | null>(null);
  const [pending, startTransition] = useTransition();
  const save = () => {
    startTransition(async () => {
      const answer = await chooseToolsAction(server.id, toolsBodyOf(choices));
      if (answer.ok === true) {
        setFailure(null);
        onSaved(answer.value);
      } else {
        setFailure(answer.view);
      }
    });
  };
  return (
    <Sheet
      open
      onOpenChange={(value) => {
        if (!value) onClose();
      }}
      title={t("title", { name: server.name })}
      description={t("body")}
    >
      <div className="flex flex-col gap-4">
        {choices.length === 0 ? (
          <InlineAlert tone="info">{t("none")}</InlineAlert>
        ) : (
          <ul aria-label={t("listLabel")} className="m-0 flex list-none flex-col gap-2 p-0">
            {choices.map((choice) => (
              <ToolRow
                key={choice.name}
                choice={choice}
                onChange={(next) => {
                  setChoices((all) => all.map((one) => (one.name === next.name ? next : one)));
                }}
              />
            ))}
          </ul>
        )}
        {failure === null ? null : (
          <InlineAlert tone="danger">
            {failure.kind === "unavailable" ? t("notReached") : errors.text(failure)}
          </InlineAlert>
        )}
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            {t("cancel")}
          </Button>
          <Button
            variant="primary"
            loading={pending}
            disabled={choices.length === 0}
            onClick={save}
            data-testid="mcp-tools-save"
          >
            {t("save")}
          </Button>
        </div>
      </div>
    </Sheet>
  );
}
