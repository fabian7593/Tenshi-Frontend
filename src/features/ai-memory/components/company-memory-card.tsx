"use client";

import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  InfoTip,
  InlineAlert,
  Switch,
  toast,
} from "@/components/ui";
import { setCompanyMemoryAction } from "../actions";
import type { CompanyMemory } from "../memory-rules";
import { useMemoryText } from "./use-memory-text";

/**
 * In the page of the AI of the company (phase 4, 5.9): whether its people may use the memory across conversations. Off,
 * the AI neither reads nor keeps anything of anyone in the company; what each person kept stays theirs. Nobody of the
 * company sees what another person keeps, so this card has no list. Read only without `ai.knowledge`.
 */
export function CompanyMemoryCard({ initial }: { initial: CompanyMemory }) {
  const t = useTranslations("aiMemory.company");
  const done = useTranslations("aiMemory.done");
  const texts = useMemoryText(0);
  const [view, setView] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const turn = (next: boolean) => {
    setError(null);
    start(async () => {
      const result = await setCompanyMemoryAction(next);
      if (result.ok !== true) {
        setError(texts.ofError(result.view));
        return;
      }
      setView(result.value);
      toast({ title: done(result.value.enabled ? "on" : "off"), tone: "success" });
    });
  };

  return (
    <Card data-testid="company-memory">
      <CardHeader>
        <CardTitle>{t("title")}</CardTitle>
        <p className="m-0 text-sm text-muted">{t("body")}</p>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <div className="flex items-start justify-between gap-3">
          <span className="flex items-center gap-1.5 font-medium">
            {t("switch")}
            <InfoTip label={t("helpLabel")} help={t("help")} />
          </span>
          <Switch
            checked={view.enabled}
            onCheckedChange={turn}
            label={t("switch")}
            disabled={!view.canEdit || pending}
          />
        </div>
        <p className="m-0 text-sm text-muted">{t(view.mode)}</p>
        {view.canEdit ? null : <p className="m-0 text-xs text-muted">{t("readOnly")}</p>}
        {error === null ? null : <InlineAlert tone="danger">{error}</InlineAlert>}
      </CardContent>
    </Card>
  );
}
