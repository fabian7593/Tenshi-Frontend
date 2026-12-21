"use client";

import { useFormatter, useTranslations } from "next-intl";
import {
  Badge,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  InfoTip,
  Progress,
} from "@/components/ui";
import { usedPercent, type ChatView } from "../rules";

/** Whether the chat is on, and the conversations of this month against its limit. */
export function UsageCard({ view }: { view: ChatView }) {
  const t = useTranslations("customerChat.usage");
  const format = useFormatter();
  const percent = usedPercent(view.usage);
  const resets = format.dateTime(new Date(view.usage.resetsAt), { dateStyle: "long" });
  const on = view.state === "on";
  return (
    <Card data-testid="chat-usage">
      <CardHeader>
        <CardTitle className="flex items-center justify-between gap-2">
          <span className="flex items-center gap-1.5">
            {t("title")}
            <InfoTip label={t("helpLabel")} help={t("help")} />
          </span>
          <Badge tone={on ? "success" : "neutral"}>{on ? t("on") : t("off")}</Badge>
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <p className="m-0 text-2xl font-semibold tabular-nums">
          {view.usage.limit === null
            ? t("usedNoLimit", { used: view.usage.used })
            : t("used", { used: view.usage.used, limit: view.usage.limit })}
        </p>
        {percent === null ? null : (
          <Progress
            label={t("bar")}
            value={percent}
            tone={percent >= 100 ? "danger" : percent >= 80 ? "warning" : "accent"}
          />
        )}
        <p className="m-0 text-sm text-muted">
          {percent !== null && percent >= 100
            ? t("full", { date: resets })
            : t("resets", { date: resets })}
        </p>
      </CardContent>
    </Card>
  );
}
