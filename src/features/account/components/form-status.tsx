"use client";

import { useTranslations } from "next-intl";
import { InlineAlert } from "@/components/ui";
import type { AccountState } from "../schemas";

/** Result of an account form: a success note, or the reason it failed (a message key, or the backend's own text). */
export function FormStatus({ state, success }: { state: AccountState; success?: string }) {
  const t = useTranslations("account.status");
  if (state.ok === true && success !== undefined)
    return <InlineAlert tone="success">{success}</InlineAlert>;
  if (state.error === undefined) return null;
  const text =
    state.error === "backend" && state.backendMessage !== undefined
      ? state.backendMessage
      : t(state.error);
  return <InlineAlert tone="danger">{text}</InlineAlert>;
}
