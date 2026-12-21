"use client";

import { useTranslations } from "next-intl";
import type { ErrorView } from "@/lib/api-error";
import { useErrorText } from "@/lib/api-error/use-error-text";
import { refusalOf, type MemoryRefusal } from "../memory-rules";

/**
 * Why something was not remembered, said simply: the rules of the memory (private data, the rules of the company, too
 * long, full, off) have their own sentence; any other failure, the usual one.
 */
export function useMemoryText(max: number) {
  const t = useTranslations("aiMemory.refused");
  const errors = useErrorText();
  const refusal = (reason: MemoryRefusal | "required"): string => t(reason, { max });
  const ofError = (view: ErrorView): string => {
    if (view.reason === "required") return refusal("required");
    const known = refusalOf(view.reason);
    return known === null ? errors.text(view) : refusal(known);
  };
  return { refusal, ofError };
}
