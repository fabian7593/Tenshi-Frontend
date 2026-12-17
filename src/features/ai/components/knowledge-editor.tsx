"use client";

import { Ban } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Checkbox,
  InlineAlert,
  RadioGroup,
} from "@/components/ui";
import type { ErrorView } from "@/lib/api-error";
import { useErrorText } from "@/lib/api-error/use-error-text";
import { saveKnowledgeAction } from "../actions/knowledge";
import {
  APP_LEVELS,
  KNOWLEDGE_KINDS,
  KNOWLEDGE_MODES,
  isDecidable,
  policyOf,
  policyUsable,
  type AppLevel,
  type KnowledgeKind,
  type KnowledgeMode,
  type KnowledgePolicy,
  type KnowledgeView,
} from "../knowledge-rules";

const isMode = (value: string): value is KnowledgeMode =>
  (KNOWLEDGE_MODES as readonly string[]).includes(value);
const isLevel = (value: string): value is AppLevel =>
  (APP_LEVELS as readonly string[]).includes(value);

const same = (a: KnowledgePolicy, b: KnowledgePolicy) =>
  a.app.level === b.app.level &&
  KNOWLEDGE_KINDS.every(
    (kind) => a[kind].mode === b[kind].mode && a[kind].default === b[kind].default,
  );

/**
 * P11, what the AI may use (4c, d25): the files of the company, the general knowledge of the model, the web and (5b,
 * P15) the app, each off, on, or the choice of each person (with "On to start"). The app also says what it may do there:
 * only read, or change with the approval of the person. A kind the platform or the plan does not have is shown off with
 * why; while the model of the app is not fit, the company decides and it counts when it is. Saving is refused while nothing is left to answer with; without `ai.knowledge` the card is read only.
 */
export function KnowledgeEditor({ initial }: { initial: KnowledgeView }) {
  const t = useTranslations("ai.knowledge");
  const errors = useErrorText();
  const [view, setView] = useState(initial);
  const [policy, setPolicy] = useState(() => policyOf(initial));
  const [error, setError] = useState<ErrorView | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, start] = useTransition();
  const usable = policyUsable(view, policy);
  const changed = !same(policy, policyOf(view));
  const editable = view.canEdit && !pending;

  const change = (kind: KnowledgeKind, next: Partial<KnowledgePolicy["app"]>) => {
    setSaved(false);
    setError(null);
    setPolicy((current) => ({ ...current, [kind]: { ...current[kind], ...next } }));
  };
  const save = () => {
    start(async () => {
      const result = await saveKnowledgeAction(policy);
      if (result.ok === true) {
        setView(result.knowledge);
        setPolicy(policyOf(result.knowledge));
        setSaved(true);
      } else setError(result.view);
    });
  };
  const titleOf = (kind: KnowledgeKind) =>
    kind === "web" && view.webSource === "wikipedia"
      ? t("kind.web.titleWikipedia")
      : t(`kind.${kind}.title`);
  const errorText = (shown: ErrorView) =>
    shown.reason === "nothing_to_use" ? t("nothing") : errors.text(shown);

  return (
    <Card data-testid="ai-knowledge">
      <CardHeader>
        <CardTitle>{t("title")}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <p className="m-0 text-sm text-muted">{t("body")}</p>
        {KNOWLEDGE_KINDS.map((kind) => {
          const rule = view.rules[kind];
          const chosen = policy[kind];
          const decidable = isDecidable(rule);
          return (
            <section
              key={kind}
              className="flex flex-col gap-1 border-t border-border pt-3"
              aria-labelledby={`ai-knowledge-${kind}-title`}
              data-testid={`ai-knowledge-${kind}`}
            >
              <h3 id={`ai-knowledge-${kind}-title`} className="m-0 text-sm font-semibold">
                {titleOf(kind)}
              </h3>
              <p className="m-0 text-sm text-muted">
                {kind === "web" && view.webSource === "wikipedia"
                  ? t("kind.web.wikipedia")
                  : t(`kind.${kind}.body`)}
              </p>
              {kind === "web" && rule.available && view.webCredits > 0 ? (
                <p className="m-0 text-sm" data-testid="ai-knowledge-web-cost">
                  {t("webCost", { count: view.webCredits })}
                </p>
              ) : null}
              {rule.available ? null : (
                <p
                  className="m-0 flex items-center gap-1.5 text-sm text-muted"
                  data-testid={`ai-knowledge-${kind}-unavailable`}
                >
                  <Ban className="size-4 shrink-0" aria-hidden />
                  {t(`unavailable.${rule.unavailableReason ?? "not_in_plan"}`)}
                </p>
              )}
              <RadioGroup
                label={titleOf(kind)}
                name={`ai-knowledge-${kind}`}
                value={chosen.mode}
                onValueChange={(value) => {
                  if (isMode(value)) change(kind, { mode: value });
                }}
                options={KNOWLEDGE_MODES.map((mode) => ({ value: mode, label: t(`mode.${mode}`) }))}
                orientation="horizontal"
                disabled={!editable || !decidable}
              />
              {kind === "app" && decidable && chosen.mode !== "off" ? (
                <div className="flex flex-col gap-1" data-testid="ai-knowledge-app-level">
                  <p className="m-0 mt-1 text-sm font-medium" aria-hidden>
                    {t("level.title")}
                  </p>
                  <RadioGroup
                    label={t("level.title")}
                    name="ai-knowledge-app-level"
                    value={policy.app.level}
                    onValueChange={(value) => {
                      if (isLevel(value)) change("app", { level: value });
                    }}
                    options={APP_LEVELS.map((level) => ({
                      value: level,
                      label: t(`level.${level}.title`),
                      hint: t(`level.${level}.hint`),
                    }))}
                    disabled={!editable}
                  />
                </div>
              ) : null}
              {chosen.mode === "choice" && decidable ? (
                <Checkbox
                  label={t("startOn")}
                  hint={t("startOnHint")}
                  checked={chosen.default}
                  disabled={!editable}
                  onChange={(event) => {
                    change(kind, { default: event.target.checked });
                  }}
                  data-testid={`ai-knowledge-${kind}-default`}
                />
              ) : null}
            </section>
          );
        })}
        {usable ? null : <InlineAlert tone="warning">{t("nothing")}</InlineAlert>}
        {error === null ? null : <InlineAlert tone="danger">{errorText(error)}</InlineAlert>}
        {view.canEdit ? (
          <div className="flex flex-wrap items-center gap-3">
            <Button
              onClick={save}
              disabled={!changed || !usable || pending}
              data-testid="ai-knowledge-save"
            >
              {t("save")}
            </Button>
            {saved ? (
              <span className="text-sm text-muted" role="status">
                {t("saved")}
              </span>
            ) : null}
          </div>
        ) : (
          <p className="m-0 text-sm text-muted">{t("readOnly")}</p>
        )}
      </CardContent>
    </Card>
  );
}
