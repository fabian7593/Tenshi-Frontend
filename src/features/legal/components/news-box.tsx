"use client";

import { useTranslations } from "next-intl";
import { Checkbox } from "@/components/ui";
import { NEWS_FIELD } from "../fields";

/**
 * "I want to get news by email": apart from the texts that must be accepted, never ticked beforehand and never needed to
 * continue. Shown only where the backend asks for the news (`newsletter` of the capabilities).
 */
export function NewsBox({
  checked,
  onChange,
}: {
  checked: boolean;
  onChange: (wanted: boolean) => void;
}) {
  const t = useTranslations("legal.news");
  return (
    <div className="flex flex-col" data-testid="news-box">
      <Checkbox
        name={NEWS_FIELD}
        checked={checked}
        onChange={(event) => {
          onChange(event.target.checked);
        }}
        aria-describedby="news-box-hint"
        label={t("label")}
      />
      <p id="news-box-hint" className="m-0 ps-8 text-[13px] text-muted">
        {t("hint")}
      </p>
    </div>
  );
}
