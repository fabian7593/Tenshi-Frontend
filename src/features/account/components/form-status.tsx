"use client";

import { useTranslations } from "next-intl";
import { InlineAlert } from "@/components/ui";
import { useErrorText } from "@/lib/api-error/use-error-text";
import type { AccountState } from "../schemas";

/** Result of an account form: a success note, or the reason it failed (a message key, or the text of a backend code). */
export function FormStatus({ state, success }: { state: AccountState; success?: string }) {
  const t = useTranslations("account.status");
  const errors = useErrorText();
  if (state.ok === true && success !== undefined)
    return <InlineAlert tone="success">{success}</InlineAlert>;
  if (state.error === undefined) return null;
  const text =
    state.error === "backend" && state.backend !== undefined
      ? errors.text(state.backend)
      : t(state.error);
  return <InlineAlert tone="danger">{text}</InlineAlert>;
}
