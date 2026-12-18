"use client";

import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui";
import type { PromptRow, PromptVersion } from "../rules";

const TONE = {
  active: "success",
  test: "accent",
  draft: "warning",
  published: "neutral",
  archived: "neutral",
} as const;

/** What a version is doing now: it answers, it is on trial, it is a draft, or it waits in the history. */
export function VersionBadge({ prompt, version }: { prompt: PromptRow; version: PromptVersion }) {
  const t = useTranslations("aiPrompts.state");
  const state =
    prompt.active === version.version
      ? "active"
      : prompt.test?.version === version.version
        ? "test"
        : version.state;
  return <Badge tone={TONE[state]}>{t(state)}</Badge>;
}
