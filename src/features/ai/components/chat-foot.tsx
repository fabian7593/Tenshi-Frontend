"use client";

import { ArrowDown } from "lucide-react";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { cn, IconButton } from "@/components/ui";
import { frontendConfig } from "../../../../tenshi-web.config";

/**
 * On a phone the tab bar is fixed at the bottom: the box of the question stays over it (with the menu as tabs), and the
 * strip under the box hides the text that scrolls behind.
 */
const OVER_TABS =
  frontendConfig.LAYOUT.MOBILE_NAVIGATION === "tabs"
    ? "max-md:bottom-[4.75rem] max-md:after:absolute max-md:after:inset-x-0 max-md:after:top-full max-md:after:h-8 max-md:after:bg-bg"
    : "";

/** What stays at the foot of the chat while the conversation scrolls, with "Go to the end" over it while [away]. */
export function ChatFoot({
  away,
  onEnd,
  children,
}: {
  /** The end of the conversation is not in sight. */
  away: boolean;
  onEnd: () => void;
  children: ReactNode;
}) {
  const t = useTranslations("ai.chat");
  return (
    <div className={cn("sticky bottom-0 flex flex-col gap-1 bg-bg pb-2 pt-1", OVER_TABS)}>
      {!away ? null : (
        <IconButton
          label={t("toEnd")}
          variant="filled"
          className="absolute -top-12 left-1/2 -translate-x-1/2 rounded-full shadow-md"
          onClick={onEnd}
          data-testid="chat-to-end"
        >
          <ArrowDown aria-hidden />
        </IconButton>
      )}
      {children}
    </div>
  );
}
