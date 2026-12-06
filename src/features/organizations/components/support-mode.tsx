"use client";

import { useTranslations } from "next-intl";
import { createContext, useContext, type ReactNode } from "react";
import type { SupportMode } from "@/lib/session";
import { blockedBySupport } from "../console-rules";

const Mode = createContext<SupportMode | null>(null);

/**
 * Tells the buttons below it whether the session is a support visit and in which mode, so each button that changes
 * something can turn itself off and say why. The layout of the app puts it around every page.
 */
export function SupportModeProvider({
  mode,
  children,
}: {
  mode: SupportMode | null;
  children: ReactNode;
}) {
  return <Mode.Provider value={mode}>{children}</Mode.Provider>;
}

/**
 * The reason a support visit blocks the action that needs `permission`, written for a tooltip or a line of text, or
 * `null` when nothing blocks it. Disabling is comfort: the backend answers 403 `support_read_only` or
 * `support_not_allowed` to a call that gets through.
 */
export function useSupportBlock(permission: string): string | null {
  const mode = useContext(Mode);
  const t = useTranslations("organizations.support");
  const block = blockedBySupport(mode, permission);
  if (block === null) return null;
  return block === "read_only" ? t("readOnly") : t("notAllowed");
}
