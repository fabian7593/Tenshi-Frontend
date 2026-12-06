"use client";

import { useTranslations } from "next-intl";
import { capitalizeProvider } from "../config/oauth";

/**
 * The name of a login provider as the person reads it: the text of `auth.providers.<name>` when the messages have one
 * (Google, GitHub, LinkedIn), else the name with a capital letter. A provider the project registered needs no change here.
 */
export function useProviderLabel(): (provider: string) => string {
  const t = useTranslations("auth.providers");
  return (provider) => (t.has(provider) ? t(provider) : capitalizeProvider(provider));
}
