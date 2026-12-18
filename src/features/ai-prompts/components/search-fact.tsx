"use client";

import { useTranslations } from "next-intl";
import { Card, CardContent, InfoTip } from "@/components/ui";

/** One thing about the search: its name with an (i), the value and a line that says it in other words. */
export function SearchFact({
  id,
  name,
  value,
  detail,
  help,
}: {
  id: string;
  name: string;
  value: string;
  detail: string;
  help: string;
}) {
  const t = useTranslations("aiPrompts.search");
  return (
    <Card data-testid={`search-${id}`}>
      <CardContent className="flex flex-col gap-1">
        <div className="flex items-center gap-1.5 text-[13px] font-medium text-muted">
          <span>{name}</span>
          <InfoTip label={t("helpLabel", { name })} help={help} />
        </div>
        <p className="m-0 font-display text-xl font-bold tabular-nums [overflow-wrap:anywhere]">
          {value}
        </p>
        <p className="m-0 text-[13px] text-muted">{detail}</p>
      </CardContent>
    </Card>
  );
}
