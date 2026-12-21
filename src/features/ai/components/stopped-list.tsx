"use client";

import { useFormatter, useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  InlineAlert,
  RadioGroup,
} from "@/components/ui";
import { useMoment } from "@/lib/i18n/use-moment";
import type { ErrorView } from "@/lib/api-error";
import { useErrorText } from "@/lib/api-error/use-error-text";
import { loadStoppedAction } from "../actions/rules";
import { STOPPED_DAYS, STOP_RULES, type StoppedPage } from "../company-rules";

/**
 * P14, the questions the rules stopped (4d): how many of each rule in the last days and, newest first, when, who, which
 * rule and what of it matched. Never the text of the question: the backend does not keep it. For who has `ai.rules`.
 */
export function StoppedList({ initial }: { initial: StoppedPage }) {
  const t = useTranslations("ai.rules.stopped");
  const rules = useTranslations("ai.rules.rule");
  const format = useFormatter();
  const moment = useMoment();
  const errors = useErrorText();
  const [page, setPage] = useState(initial);
  const [error, setError] = useState<ErrorView | null>(null);
  const [pending, start] = useTransition();
  const shownTotal = STOP_RULES.reduce((sum, rule) => sum + page.byRule[rule], 0);

  const load = (days: number, more: boolean) => {
    start(async () => {
      const result = await loadStoppedAction({ days, offset: more ? page.items.length : 0 });
      if (result.ok === true) {
        setError(null);
        setPage(
          more ? { ...result.page, items: [...page.items, ...result.page.items] } : result.page,
        );
      } else setError(result.view);
    });
  };

  return (
    <Card data-testid="ai-stopped">
      <CardHeader>
        <CardTitle>{t("title")}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <p className="m-0 text-sm text-muted">{t("body")}</p>
        <RadioGroup
          label={t("period")}
          name="ai-stopped-days"
          value={String(page.days)}
          onValueChange={(value) => {
            load(Number(value), false);
          }}
          options={STOPPED_DAYS.map((days) => ({
            value: String(days),
            label: t("days", { days }),
          }))}
          orientation="horizontal"
          disabled={pending}
        />
        <ul className="m-0 flex list-none flex-wrap gap-2 p-0" aria-label={t("byRule")}>
          {STOP_RULES.map((rule) => (
            <li key={rule} data-testid={`ai-stopped-count-${rule}`}>
              <Badge tone={page.byRule[rule] > 0 ? "warning" : "neutral"}>
                {rules(rule)}: {format.number(page.byRule[rule])}
              </Badge>
            </li>
          ))}
        </ul>
        {error === null ? null : <InlineAlert tone="danger">{errors.text(error)}</InlineAlert>}
        {page.items.length === 0 ? (
          <p className="m-0 text-sm text-muted" data-testid="ai-stopped-empty">
            {t("empty")}
          </p>
        ) : (
          <ol
            className="m-0 flex list-none flex-col divide-y divide-border p-0"
            data-testid="ai-stopped-list"
          >
            {page.items.map((item) => (
              <li
                key={item.id}
                className="flex flex-wrap items-baseline gap-x-3 gap-y-1 py-2 text-sm"
              >
                <span className="text-muted tabular-nums">
                  {moment(item.date, { dateStyle: "medium", timeStyle: "short" })}
                </span>
                <span className="font-medium">{item.person ?? t("unknown")}</span>
                <span>{rules(item.rule)}</span>
                {item.detail === null ? null : (
                  <span className="text-muted [overflow-wrap:anywhere]">«{item.detail}»</span>
                )}
                <span className="text-xs text-muted">{t(`stage.${item.stage}`)}</span>
              </li>
            ))}
          </ol>
        )}
        {page.items.length < shownTotal ? (
          <div>
            <Button
              variant="secondary"
              size="sm"
              disabled={pending}
              onClick={() => {
                load(page.days, true);
              }}
              data-testid="ai-stopped-more"
            >
              {t("more")}
            </Button>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
