"use client";

import { useTranslations } from "next-intl";
import type { PromptVersion } from "./rules";

/** Who wrote a draft or published a version, with its date, or the date alone when nobody is known. */
export function useVersionStory(): (version: PromptVersion, date: string) => string {
  const t = useTranslations("aiPrompts.versions");
  return (version, date) => {
    const draft = version.state === "draft";
    const name = draft ? version.writtenBy : version.publishedBy;
    const who = name === null ? date : t(draft ? "writtenBy" : "publishedBy", { name, date });
    return version.fromApp ? `${who} · ${t("fromApp")}` : who;
  };
}
