"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Button, Field, InlineAlert, Textarea } from "@/components/ui";
import { useHelp } from "@/lib/i18n/use-help";
import { continueRunAction, type RunState as ActionState } from "../actions/agents";
import { CHANGES_MAX, type pendingCallOf } from "../agents-rules";
import { useToolText } from "./run-texts";

/**
 * An action that waits for the person, with exactly what it will do, in words: never the route of the API it calls, that
 * a person does not know. "Approve", "Reject" or "Ask for changes" (3.1.27): what they write goes back to the AI, which
 * proposes the action again with it; nothing is done until they approve. When the AI read a text of other people before it
 * asked (3.2.6), it says so first: that text may be the one that wants the action, not the person.
 */
export function RunApproval({
  runId,
  call,
  pending,
  act,
}: {
  runId: string;
  call: NonNullable<ReturnType<typeof pendingCallOf>>;
  pending: boolean;
  act: (work: () => Promise<ActionState>, done?: () => void) => void;
}) {
  const t = useTranslations("ai.runs.live.approval");
  const help = useHelp("ai.help");
  const toolText = useToolText();
  const [changes, setChanges] = useState<string | null>(null);

  return (
    <>
      <h2 className="m-0 text-base font-semibold">{t("title")}</h2>
      {call.warning !== null && (
        <InlineAlert tone={call.warning === "suspicious" ? "danger" : "warning"}>
          <div data-testid="ai-run-warning" data-warning={call.warning}>
            <strong className="block font-semibold">{t(`${call.warning}Title`)}</strong>
            {t(call.warning)}
          </div>
        </InlineAlert>
      )}
      <p className="m-0 text-sm text-muted">{t("text")}</p>
      <dl
        className="m-0 grid gap-x-4 gap-y-1 text-sm sm:grid-cols-[auto_1fr]"
        data-testid="ai-run-call"
      >
        <dt className="text-muted">{t("action")}</dt>
        <dd className="m-0 font-medium">{toolText.tool(call.tool)}</dd>
        {call.lines.map((line) => (
          <div key={line.name} className="contents">
            <dt className="text-muted">{toolText.argument(line.name)}</dt>
            <dd className="m-0 [overflow-wrap:anywhere]">{line.value}</dd>
          </div>
        ))}
      </dl>
      {changes === null ? (
        <div className="flex flex-wrap gap-2">
          <Button
            variant="primary"
            loading={pending}
            onClick={() => {
              act(() => continueRunAction(runId, { approve: true }));
            }}
            data-testid="ai-run-approve"
          >
            {t("approve")}
          </Button>
          <Button
            variant="secondary"
            disabled={pending}
            onClick={() => {
              setChanges("");
            }}
            data-testid="ai-run-changes"
          >
            {t("changes")}
          </Button>
          <Button
            variant="secondary"
            disabled={pending}
            onClick={() => {
              act(() => continueRunAction(runId, { approve: false }));
            }}
            data-testid="ai-run-reject"
          >
            {t("reject")}
          </Button>
        </div>
      ) : (
        <form
          className="flex flex-col gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            const wanted = changes.trim();
            if (wanted === "") return;
            act(
              () => continueRunAction(runId, { approve: false, changes: wanted }),
              () => {
                setChanges(null);
              },
            );
          }}
        >
          <Field
            label={t("changesLabel")}
            {...help("changes", t("changesLabel"))}
            hint={t("changesHint")}
            required
          >
            {(control) => (
              <Textarea
                {...control}
                rows={2}
                maxLength={CHANGES_MAX}
                placeholder={t("changesPlaceholder")}
                value={changes}
                onChange={(event) => {
                  setChanges(event.target.value);
                }}
                data-testid="ai-run-changes-text"
              />
            )}
          </Field>
          <div className="flex flex-wrap gap-2">
            <Button
              type="submit"
              variant="primary"
              loading={pending}
              disabled={changes.trim() === ""}
              data-testid="ai-run-changes-send"
            >
              {t("changesSend")}
            </Button>
            <Button
              variant="secondary"
              disabled={pending}
              onClick={() => {
                setChanges(null);
              }}
            >
              {t("changesCancel")}
            </Button>
          </div>
        </form>
      )}
    </>
  );
}
