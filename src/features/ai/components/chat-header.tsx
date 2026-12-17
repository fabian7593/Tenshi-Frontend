"use client";

import { MessagesSquare } from "lucide-react";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { Button, Select } from "@/components/ui";

/**
 * The top of a conversation: the list of the others (a button on a phone), its title, how full it is ([meter]) and the
 * level of AI (a choice only when the person has more than one).
 */
export function ChatHeader({
  title,
  tiers,
  tier,
  onTier,
  busy,
  readOnly,
  onList,
  meter,
}: {
  title: string;
  tiers: readonly string[];
  tier: string;
  onTier: (tier: string) => void;
  busy: boolean;
  readOnly: boolean;
  onList: () => void;
  meter: ReactNode;
}) {
  const t = useTranslations("ai.chat");
  const label = (key: string) => (t.has(`tier.${key}`) ? t(`tier.${key}`) : key);
  return (
    <header className="flex flex-wrap items-center gap-2 border-b border-border pb-3">
      <Button
        variant="secondary"
        size="sm"
        className="md:hidden"
        onClick={onList}
        data-testid="chat-open-list"
      >
        <MessagesSquare aria-hidden />
        {t("listLabel")}
      </Button>
      <h2 className="m-0 min-w-0 flex-1 truncate text-base font-semibold" data-testid="chat-title">
        {title}
      </h2>
      {meter}
      {tiers.length > 1 && !readOnly ? (
        <Select
          label={t("tierLabel")}
          value={tier}
          onValueChange={onTier}
          options={tiers.map((key) => ({ value: key, label: label(key) }))}
          disabled={busy}
          className="w-auto"
        />
      ) : (
        <span className="text-sm text-muted" data-testid="chat-tier">
          {label(tier)}
        </span>
      )}
    </header>
  );
}
