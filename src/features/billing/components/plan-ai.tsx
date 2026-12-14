"use client";

import { useFormatter, useLocale, useTranslations } from "next-intl";
import { Badge, Field, Input, Switch } from "@/components/ui";
import type { ApiIssue } from "@/lib/api-error";
import { useErrorText } from "@/lib/api-error/use-error-text";
import { formatMoney } from "../money";
import {
  rolloverTimes,
  worstCase,
  type AiPlanPiece,
  type MarginsView,
  type PlanAiDraft,
} from "../plan-ai";

/** A switch with its title and help at the left, as the other switches of the editor. */
function SwitchRow({
  title,
  hint,
  checked,
  onChange,
  testId,
}: {
  title: string;
  hint: string;
  checked: boolean;
  onChange: (value: boolean) => void;
  testId: string;
}) {
  return (
    <div className="flex items-start justify-between gap-4" data-testid={testId}>
      <div className="flex min-w-0 flex-col gap-0.5">
        <span className="text-sm font-semibold">{title}</span>
        <span className="text-[13px] text-muted">{hint}</span>
      </div>
      <Switch label={title} checked={checked} onCheckedChange={onChange} />
    </div>
  );
}

/** A whole number typed as text; empty has its own meaning, told by the hint. */
function WholeField({
  label,
  hint,
  value,
  onChange,
  issue,
  testId,
}: {
  label: string;
  hint: string;
  value: string;
  onChange: (value: string) => void;
  issue: ApiIssue | undefined;
  testId: string;
}) {
  const errors = useErrorText();
  return (
    <Field
      label={label}
      hint={hint}
      error={issue === undefined ? undefined : errors.issueText(issue, label)}
    >
      {(control) => (
        <Input
          {...control}
          data-testid={testId}
          inputMode="numeric"
          autoComplete="off"
          value={value}
          onChange={(event) => {
            onChange(event.target.value);
          }}
        />
      )}
    </Field>
  );
}

/**
 * "Can this plan lose money?" (decision d15): the credits of a period all spent in the most expensive model the plan may
 * use, against its price. It moves while the person types; the backend refuses the plan anyway when it is over the limit.
 */
function LossCheck({
  ai,
  margins,
  priceUsd,
}: {
  ai: PlanAiDraft;
  margins: MarginsView;
  priceUsd: number | null;
}) {
  const t = useTranslations("billing.editor.ai.risk");
  const format = useFormatter();
  const locale = useLocale();
  // Dollars to cents, and the one writer of money of the project
  const usd = (value: number) => formatMoney(Math.round(value * 100), "USD", locale);
  const result = worstCase(ai, margins, priceUsd);
  const line = (() => {
    switch (result.kind) {
      case "none":
        return t("none");
      case "free":
        return t("free");
      case "lifetime":
        return t("lifetime", { cost: usd(result.costUsd) });
      case "unknown_price":
        return t("unknownPrice", { cost: usd(result.costUsd) });
      case "checked":
        return t("cost", {
          cost: usd(result.costUsd),
          price: usd(result.priceUsd),
          percent: format.number(result.percent / 100, {
            style: "percent",
            maximumFractionDigits: 0,
          }),
        });
    }
  })();
  const good =
    result.kind === "none" || result.kind === "free" || (result.kind === "checked" && result.ok);
  const unknown = result.kind === "unknown_price";
  return (
    <div
      className="flex flex-col gap-2 rounded-lg border border-border bg-surface-2 p-3"
      data-testid="plan-ai-risk"
    >
      <div className="flex items-center justify-between gap-3">
        <span className="text-sm font-semibold">{t("title")}</span>
        <Badge tone={good ? "success" : unknown ? "warning" : "danger"}>
          {good ? t("good") : unknown ? t("later") : t("high")}
        </Badge>
      </div>
      <p className="m-0 text-sm">{line}</p>
      <p className="m-0 text-[13px] text-muted">
        {result.kind === "checked" && !result.ok
          ? t("highBody", { max: result.maxPercent })
          : t("rule", { max: margins.planMaxPercent })}
      </p>
    </div>
  );
}

/**
 * The section "Artificial intelligence" of the plan editor: the advanced level, the AI credits of each period with what
 * is kept and what may be owed, the limits of the sources, the pieces the plan includes (only the ones the platform sells
 * by plan, `by_plan`) and the worst case. Each part shows only when its module is on.
 */
export function PlanAi({
  ai,
  onChange,
  issues,
  pieces,
  creditsOn,
  ragOn,
  margins,
  priceUsd,
}: {
  ai: PlanAiDraft;
  onChange: (next: PlanAiDraft) => void;
  issues: readonly ApiIssue[];
  /** The pieces a plan has to include (`GET /ai/features`, `by_plan`). */
  pieces: readonly AiPlanPiece[];
  creditsOn: boolean;
  ragOn: boolean;
  /** `null`: the margins are not known (the module credits is off, or the backend did not answer). */
  margins: MarginsView | null;
  /** The price of one period in dollars (0: free; `null`: not known yet). */
  priceUsd: number | null;
}) {
  const t = useTranslations("billing.editor.ai");
  const issueOf = (field: string) => issues.find((item) => item.field === field);
  const set = <K extends keyof PlanAiDraft>(key: K, value: PlanAiDraft[K]) => {
    onChange({ ...ai, [key]: value });
  };
  const times = rolloverTimes(ai);
  return (
    <div className="flex flex-col gap-4" data-testid="plan-ai">
      <SwitchRow
        testId="plan-ai-advanced"
        title={t("advanced")}
        hint={t("advancedHint")}
        checked={ai.advanced}
        onChange={(value) => {
          set("advanced", value);
        }}
      />
      {creditsOn ? (
        <div className="grid gap-3 sm:grid-cols-3">
          <WholeField
            testId="plan-ai-credits"
            label={t("credits")}
            hint={t("creditsHint")}
            value={ai.credits}
            issue={issueOf("ai.credits")}
            onChange={(value) => {
              set("credits", value);
            }}
          />
          <WholeField
            testId="plan-ai-rollover"
            label={t("rollover")}
            hint={times === null ? t("rolloverHint") : t("rolloverTimes", { times })}
            value={ai.rollover}
            issue={issueOf("ai.rollover")}
            onChange={(value) => {
              set("rollover", value);
            }}
          />
          <WholeField
            testId="plan-ai-overage"
            label={t("overage")}
            hint={t("overageHint")}
            value={ai.overage}
            issue={issueOf("ai.overage")}
            onChange={(value) => {
              set("overage", value);
            }}
          />
        </div>
      ) : null}
      {ragOn ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <WholeField
            testId="plan-ai-documents"
            label={t("documents")}
            hint={t("noLimitHint")}
            value={ai.documents}
            issue={issueOf("ai.documents")}
            onChange={(value) => {
              set("documents", value);
            }}
          />
          <WholeField
            testId="plan-ai-storage"
            label={t("storageMb")}
            hint={t("noLimitHint")}
            value={ai.storageMb}
            issue={issueOf("ai.storageMb")}
            onChange={(value) => {
              set("storageMb", value);
            }}
          />
        </div>
      ) : null}
      {pieces.length === 0 ? null : (
        <div className="flex flex-col gap-3">
          <span className="text-[13px] text-muted">{t("piecesHint")}</span>
          {pieces.map((piece) => (
            <SwitchRow
              key={piece}
              testId={`plan-ai-piece-${piece}`}
              title={t(`piece.${piece}`)}
              hint={t(`pieceHint.${piece}`)}
              checked={ai.pieces.includes(piece)}
              onChange={(value) => {
                set(
                  "pieces",
                  value ? [...ai.pieces, piece] : ai.pieces.filter((item) => item !== piece),
                );
              }}
            />
          ))}
        </div>
      )}
      {creditsOn && margins !== null ? (
        <LossCheck ai={ai} margins={margins} priceUsd={priceUsd} />
      ) : null}
    </div>
  );
}
