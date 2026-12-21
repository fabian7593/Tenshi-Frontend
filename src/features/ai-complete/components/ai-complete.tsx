"use client";

import { Sparkles } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { Button, Field, InfoTip, InlineAlert, Textarea } from "@/components/ui";
import { useErrorText } from "@/lib/api-error/use-error-text";
import type { ErrorView } from "@/lib/api-error";
import { DESCRIPTION_MAX } from "../rules";
import type { AiCompletion } from "../use-ai-complete";
import { AiReview, type AiLabels } from "./ai-review";

/** The answer did not follow the form, or the rules of the AI stopped it: saying it another way is what helps. */
const SAY_IT_AGAIN: readonly string[] = ["structured_output", "guardrail"];
/** The sheet of the app already offers the way out (credits, or when the cap starts again): here only what happened. */
const NO_CREDITS: readonly string[] = ["insufficient_credits", "credit_cap"];

/**
 * The button "Complete with AI" of a form and its panel: the person describes what they need, the AI proposes a value for
 * the fields, and they review them one by one, accept them all or discard them. It never saves. Without an offer it draws
 * nothing; where the plan does not include it, one line says so.
 */
export function AiComplete({
  ai,
  labels,
  example,
}: {
  ai: AiCompletion;
  labels: AiLabels;
  /** What somebody could write for this form, in the words of the form. */
  example: string;
}) {
  const t = useTranslations("aiComplete");
  const [open, setOpen] = useState(false);
  const opener = useRef<HTMLButtonElement>(null);
  if (ai.offer === null) return null;
  if (ai.offer.kind === "not_in_plan")
    return (
      <p className="m-0 flex items-center gap-2 text-[13px] text-muted [&_svg]:size-4 [&_svg]:shrink-0">
        <Sparkles aria-hidden="true" />
        {t("notInPlan")}
      </p>
    );
  const decided = ai.outcome?.kind === "done" ? ai.outcome : null;
  const asking = open && decided === null;
  return (
    <div className="flex flex-col gap-3" data-testid="ai-complete">
      {asking || ai.pending.length > 0 ? (
        <Panel
          ai={ai}
          labels={labels}
          example={example}
          onClose={() => {
            setOpen(false);
            // The panel goes away with what had the focus: it goes back to the button that opened it
            setTimeout(() => opener.current?.focus(), 0);
          }}
        />
      ) : (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <Button
            ref={opener}
            onClick={() => {
              ai.again();
              setOpen(true);
            }}
          >
            <Sparkles aria-hidden="true" />
            {t("button")}
          </Button>
        </div>
      )}
      <p role="status" className="m-0 text-sm text-muted empty:absolute">
        {decided === null ? null : t(decided.accepted ? "doneAccepted" : "doneDiscarded")}
      </p>
    </div>
  );
}

function Panel({
  ai,
  labels,
  example,
  onClose,
}: {
  ai: AiCompletion;
  labels: AiLabels;
  example: string;
  onClose: () => void;
}) {
  const t = useTranslations("aiComplete");
  const box = useRef<HTMLDivElement>(null);
  const [reviewing, setReviewing] = useState(false);
  const ready = ai.pending.length > 0;
  const paid = ai.offer?.kind === "on" && ai.offer.paid;

  const settle = (decide: (names: readonly string[]) => void) => {
    decide(ai.pending);
    onClose();
  };
  return (
    <div
      ref={box}
      role="group"
      aria-label={t("button")}
      className="flex flex-col gap-4 rounded-lg border border-border bg-surface-2 p-4"
    >
      <p className="m-0 flex items-center gap-2 text-sm font-semibold [&_svg]:size-[18px] [&_svg]:shrink-0">
        <Sparkles aria-hidden="true" className="text-accent" />
        {t("button")}
        <InfoTip
          label={t("helpLabel")}
          help={t(paid ? "helpPaid" : "help")}
          example={example}
          exampleLabel={t("exampleLabel")}
        />
      </p>
      {ready ? (
        <>
          <Ready ai={ai} />
          <div className="flex flex-wrap gap-2.5">
            <Button
              variant="primary"
              data-ai-next
              onClick={() => {
                setReviewing(true);
              }}
            >
              {t("review")}
            </Button>
            <Button
              onClick={() => {
                settle(ai.accept);
              }}
            >
              {t("acceptAll")}
            </Button>
            <Button
              variant="ghost"
              onClick={() => {
                settle(ai.discard);
              }}
            >
              {t("discardAll")}
            </Button>
          </div>
        </>
      ) : (
        <Ask
          ai={ai}
          example={example}
          onClose={onClose}
          onReady={() => {
            // Only if the person is still here: the form stays open while the AI writes
            const active = document.activeElement;
            if (active !== document.body && box.current?.contains(active) !== true) return;
            setTimeout(() => box.current?.querySelector<HTMLElement>("[data-ai-next]")?.focus(), 0);
          }}
        />
      )}
      {reviewing ? (
        <AiReview
          ai={ai}
          labels={labels}
          onClose={() => {
            setReviewing(false);
            if (ai.pending.length <= 1) onClose();
          }}
        />
      ) : null}
    </div>
  );
}

/** How many fields it suggested and what it spent. */
function Ready({ ai }: { ai: AiCompletion }) {
  const t = useTranslations("aiComplete");
  const spent = ai.outcome?.kind === "ready" ? ai.outcome.credits : null;
  return (
    <p role="status" className="m-0 text-sm" data-testid="ai-complete-ready">
      {t("ready", { count: ai.pending.length })}{" "}
      {spent === null ? null : <span className="text-muted">{t("spent", { credits: spent })}</span>}
    </p>
  );
}

function Ask({
  ai,
  example,
  onClose,
  onReady,
}: {
  ai: AiCompletion;
  example: string;
  onClose: () => void;
  onReady: () => void;
}) {
  const t = useTranslations("aiComplete");
  const errors = useErrorText();
  const [description, setDescription] = useState("");
  const { outcome } = ai;
  const textOf = (view: ErrorView): string => {
    if (view.reason !== undefined && SAY_IT_AGAIN.includes(view.reason)) return t("sayItAgain");
    if (view.reason !== undefined && NO_CREDITS.includes(view.reason)) return t("noCredits");
    return errors.text(view);
  };
  return (
    <>
      {outcome?.kind === "failed" ? (
        <InlineAlert tone="danger">{textOf(outcome.view)}</InlineAlert>
      ) : null}
      <Field
        label={t("describe")}
        help={t("describeHelp")}
        example={example}
        helpLabel={t("describeLabel", { field: t("describe") })}
        exampleLabel={t("exampleLabel")}
        hint={t("describeHint")}
      >
        {(control) => (
          <Textarea
            {...control}
            ref={focusOnce}
            rows={3}
            value={description}
            maxLength={DESCRIPTION_MAX}
            placeholder={example}
            onChange={(event) => {
              setDescription(event.target.value);
            }}
          />
        )}
      </Field>
      <p role="status" className="m-0 text-sm text-muted empty:absolute">
        {ai.working ? t("working") : null}
        {!ai.working && outcome?.kind === "same"
          ? outcome.credits === null
            ? t("same")
            : `${t("same")} ${t("spent", { credits: outcome.credits })}`
          : null}
      </p>
      <div className="flex flex-wrap gap-2.5">
        <Button
          variant="primary"
          loading={ai.working}
          disabled={description.trim() === ""}
          onClick={() => {
            void ai.ask(description.trim()).then((done) => {
              if (done) onReady();
            });
          }}
        >
          {t("propose")}
        </Button>
        <Button variant="ghost" onClick={onClose} disabled={ai.working}>
          {t("cancel")}
        </Button>
      </div>
    </>
  );
}

/** The box is what the person opened the panel for. */
const focusOnce = (box: HTMLTextAreaElement | null) => {
  box?.focus();
};

/** For beside the button that saves the form, which waits while something suggested is not decided. */
export function AiPendingNote({ shown }: { shown: boolean }) {
  const t = useTranslations("aiComplete");
  return (
    <p role="status" className="m-0 text-[13px] text-muted empty:absolute">
      {shown ? t("decideFirst") : null}
    </p>
  );
}
