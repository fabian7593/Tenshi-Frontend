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
  KNOWLEDGE_KINDS,
  KNOWLEDGE_MODES,
  policyOf,
  policyUsable,
  type KnowledgeKind,
  type KnowledgeMode,
  type KnowledgePolicy,
  type KnowledgeView,
} from "../knowledge-rules";

const isMode = (value: string): value is KnowledgeMode =>
  (KNOWLEDGE_MODES as readonly string[]).includes(value);

const same = (a: KnowledgePolicy, b: KnowledgePolicy) =>
  KNOWLEDGE_KINDS.every(
    (kind) => a[kind].mode === b[kind].mode && a[kind].default === b[kind].default,
  );

/**
 * P11, what the AI may use (4c, d25): the files of the company, the general knowledge of the model and the web, each
 * off, on, or the choice of each person (with "On to start"). A kind the platform or the plan does not have is shown off
 * with why. Saving is refused while nothing is left to answer with; without `ai.knowledge` the card is read only.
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

  const change = (kind: KnowledgeKind, next: Partial<KnowledgePolicy[KnowledgeKind]>) => {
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
          return (
            <section
              key={kind}
              className="flex flex-col gap-1 border-t border-border pt-3"
              aria-labelledby={`ai-knowledge-${kind}-title`}
              data-testid={`ai-knowledge-${kind}`}
            >
              <h3 id={`ai-knowledge-${kind}-title`} className="m-0 text-sm font-semibold">
                {t(`kind.${kind}.title`)}
              </h3>
              <p className="m-0 text-sm text-muted">{t(`kind.${kind}.body`)}</p>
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
                label={t(`kind.${kind}.title`)}
                name={`ai-knowledge-${kind}`}
                value={chosen.mode}
                onValueChange={(value) => {
                  if (isMode(value)) change(kind, { mode: value });
                }}
                options={KNOWLEDGE_MODES.map((mode) => ({ value: mode, label: t(`mode.${mode}`) }))}
                orientation="horizontal"
                disabled={!editable || !rule.available}
              />
              {chosen.mode === "choice" && rule.available ? (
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
