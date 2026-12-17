"use client";

import { Plus, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button, IconButton, Input } from "@/components/ui";
import type { CompanyRules, ForbiddenTopic } from "../company-rules";

/** The forbidden topics of the rules (4d): a name and an example question each, added and removed one by one. */
export function TopicsField({
  topics,
  max,
  problem,
  canEdit,
  disabled,
  onChange,
}: {
  topics: readonly ForbiddenTopic[];
  max: number;
  problem: boolean;
  canEdit: boolean;
  disabled: boolean;
  onChange: (topics: ForbiddenTopic[]) => void;
}) {
  const t = useTranslations("ai.rules");
  return (
    <section className="flex flex-col gap-2" aria-labelledby="ai-rules-topics-title">
      <h3 id="ai-rules-topics-title" className="m-0 text-sm font-semibold">
        {t("topics.label")}
      </h3>
      <p className="m-0 text-[13px] text-muted">{t("topics.hint")}</p>
      {topics.map((topic, index) => (
        // The position is the identity of a row being written (two rows may share a name until saved)
        <div key={index} className="flex flex-wrap items-start gap-2" data-testid="ai-rules-topic">
          <Input
            aria-label={t("topics.name")}
            className="min-w-40 flex-1"
            value={topic.name}
            placeholder={t("topics.namePlaceholder")}
            disabled={disabled}
            onChange={(event) => {
              onChange(
                topics.map((item, at) =>
                  at === index ? { ...item, name: event.target.value } : item,
                ),
              );
            }}
          />
          <Input
            aria-label={t("topics.example")}
            className="min-w-56 flex-[2]"
            value={topic.example}
            placeholder={t("topics.examplePlaceholder")}
            disabled={disabled}
            onChange={(event) => {
              onChange(
                topics.map((item, at) =>
                  at === index ? { ...item, example: event.target.value } : item,
                ),
              );
            }}
          />
          {canEdit ? (
            <IconButton
              label={t("topics.remove")}
              variant="ghost"
              disabled={disabled}
              onClick={() => {
                onChange(topics.filter((_, at) => at !== index));
              }}
            >
              <Trash2 aria-hidden />
            </IconButton>
          ) : null}
        </div>
      ))}
      {problem ? (
        <p role="alert" className="m-0 text-[13px] font-medium text-danger">
          {t("topics.problem", { max })}
        </p>
      ) : null}
      {canEdit ? (
        <div>
          <Button
            variant="secondary"
            size="sm"
            disabled={disabled || topics.length >= max}
            onClick={() => {
              onChange([...topics, { name: "", example: "" }]);
            }}
            data-testid="ai-rules-topic-add"
          >
            <Plus aria-hidden />
            {t("topics.add")}
          </Button>
        </div>
      ) : topics.length === 0 ? (
        <p className="m-0 text-sm text-muted">{t("none")}</p>
      ) : null}
    </section>
  );
}

/** Rules that also apply and this company does not change: the ones of its agency, the floor of the platform. */
export function Others({ title, rules }: { title: string; rules: Partial<CompanyRules> }) {
  const t = useTranslations("ai.rules");
  const list = (label: string, items: readonly string[] | undefined) =>
    items !== undefined && items.length > 0 ? `${label}: ${items.join(", ")}` : null;
  const lines = [
    rules.business ? `${t("business.label")}: ${rules.business}` : null,
    rules.onlyWork ? t("onlyWork.label") : null,
    list(t("competitors.label"), rules.competitors),
    list(
      t("topics.label"),
      rules.forbiddenTopics?.map((topic) => topic.name),
    ),
    list(t("words.label"), rules.blockedWords),
    rules.harmful === "strict" ? `${t("harmful.label")}: ${t("harmful.strict")}` : null,
  ].filter((line): line is string => line !== null);
  return (
    <section
      className="flex flex-col gap-1 rounded-md border border-border bg-surface-2 p-3"
      data-testid="ai-rules-others"
    >
      <h3 className="m-0 text-sm font-semibold">{title}</h3>
      {lines.length === 0 ? (
        <p className="m-0 text-sm text-muted">{t("none")}</p>
      ) : (
        lines.map((line) => (
          <p key={line} className="m-0 text-sm [overflow-wrap:anywhere]">
            {line}
          </p>
        ))
      )}
    </section>
  );
}
