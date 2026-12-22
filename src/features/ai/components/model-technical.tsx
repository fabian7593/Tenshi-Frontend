"use client";

import { useTranslations } from "next-intl";
import { Accordion, DescriptionList } from "@/components/ui";
import type { ExaminedModel } from "../exams-rules";

/** What only who installs the app needs of a model: its name for its provider, who uses it and where it is set. Folded. */
export function ModelTechnical({ model }: { model: ExaminedModel }) {
  const t = useTranslations("ai.exams");
  return (
    <Accordion
      headingLevel={3}
      items={[
        {
          value: "technical",
          title: t("technical"),
          content: (
            <DescriptionList
              items={[
                { label: t("model"), value: `${model.provider} / ${model.model}` },
                { label: t("profiles"), value: model.profiles.join(", ") },
                { label: t("settings"), value: "AI.PROFILES, AI.AGENTS" },
                ...(model.error === null || model.error === ""
                  ? []
                  : [{ label: t("lastError"), value: model.error }]),
              ]}
            />
          ),
        },
      ]}
    />
  );
}
