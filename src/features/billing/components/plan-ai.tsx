"use client";

import { useFormatter, useLocale, useTranslations } from "next-intl";
import { Badge, Field, Input } from "@/components/ui";
import type { ApiIssue } from "@/lib/api-error";
import { useErrorText } from "@/lib/api-error/use-error-text";
import { formatMoney } from "../money";
import {
  rolloverTimes,
  worstCase,
  type AiPlanPiece,
  type MarginsView,
  type PlanAiDraft,
  type PlanMoney,
} from "../plan-ai";
import { SwitchRow } from "./switch-row";
import { useFieldHelp, type FieldHelp } from "./use-field-help";

/** A whole number typed as text; empty has its own meaning, told by the hint. */
function WholeField({
  label,
  hint,
  help,
  value,
  onChange,
  issue,
  testId,
}: {
  label: string;
  hint: string;
  help: FieldHelp;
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
      {...help}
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
 * use, against its price. It moves while the person types; the backend refuses the change anyway when it is over the limit.
 */
function LossCheck({
  ai,
  margins,
  money,
}: {
  ai: PlanAiDraft;
  margins: MarginsView;
  money: PlanMoney;
}) {
  const t = useTranslations("billing.editor.ai.risk");
  const format = useFormatter();
  const locale = useLocale();
  // Dollars to cents, and the one writer of money of the project
  const usd = (value: number) => formatMoney(Math.round(value * 100), "USD", locale);
  const result = worstCase(ai, margins, money);
  const line = (() => {
    switch (result.kind) {
      case "none":
        return t("none");
      case "free":
        return t("free");
      case "no_cost":
        return t("noCost");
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
  const refused = result.kind === "lifetime" || (result.kind === "checked" && !result.ok);
  const unknown = result.kind === "unknown_price";
  return (
    <div
      className="flex flex-col gap-2 rounded-lg border border-border bg-surface-2 p-3"
      data-testid="plan-ai-risk"
    >
      <div className="flex items-center justify-between gap-3">
        <span className="text-sm font-semibold">{t("title")}</span>
        <Badge tone={refused ? "danger" : unknown ? "warning" : "success"}>
          {refused ? t("high") : unknown ? t("later") : t("good")}
        </Badge>
      </div>
      <p className="m-0 text-sm">{line}</p>
      <p className="m-0 text-[13px] text-muted">
        {result.kind === "lifetime"
          ? t("lifetimeBody")
          : t(refused ? "highBody" : "rule", { max: margins.planMaxPercent })}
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
  money,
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
  /** What the plan charges, with the discounts that are being typed. */
  money: PlanMoney;
}) {
  const t = useTranslations("billing.editor.ai");
  const issueOf = (field: string) => issues.find((item) => item.field === field);
  const set = <K extends keyof PlanAiDraft>(key: K, value: PlanAiDraft[K]) => {
    onChange({ ...ai, [key]: value });
  };
  const help = useFieldHelp("ai");
  const times = rolloverTimes(ai);
  return (
    <div className="flex flex-col gap-4" data-testid="plan-ai">
      <SwitchRow
        testId="plan-ai-advanced"
        title={t("advanced")}
        hint={t("advancedHint")}
        help={help("advanced", t("advanced"))}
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
            help={help("credits", t("credits"))}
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
            help={help("rollover", t("rollover"))}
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
            help={help("overage", t("overage"))}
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
            help={help("documents", t("documents"))}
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
            help={help("storageMb", t("storageMb"))}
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
              help={help(piece, t(`piece.${piece}`))}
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
      {creditsOn && margins !== null ? <LossCheck ai={ai} margins={margins} money={money} /> : null}
    </div>
  );
}
