"use client";

import { useTranslations } from "next-intl";
import { nameToWords } from "../notice-list";

/** The type and the design of a notification in words; the ones of a project, which have no text here, by their name. */
export function useNoticeWords() {
  const t = useTranslations("notification.values");
  const wordsOf = (group: "type" | "design") => (value: string) =>
    t.has(`${group}.${value}`) ? t(`${group}.${value}`) : nameToWords(value);
  return { typeWords: wordsOf("type"), designWords: wordsOf("design") };
}
