"use client";

import { MessagesSquare } from "lucide-react";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { Button, InfoTip, Select } from "@/components/ui";
import type { PickOption } from "../pick-rules";

/**
 * The top of a conversation: the list of the others (a button on a phone), its title, how full it is ([meter]), "Share"
 * and the level of AI, or its model with what it costs (a choice only when the person has more than one; nothing in a
 * conversation only read).
 */
export function ChatHeader({
  title,
  tiers,
  models = [],
  tier,
  onTier,
  busy,
  readOnly,
  onList,
  meter,
  share = null,
}: {
  title: string;
  tiers: readonly string[];
  /** The models of `tiers`, when the app shows them instead of the levels. */
  models?: readonly PickOption[];
  tier: string;
  onTier: (tier: string) => void;
  busy: boolean;
  readOnly: boolean;
  onList: () => void;
  meter: ReactNode;
  /** "Share": `null` when there is nothing to share, or the person may not. */
  share?: ReactNode;
}) {
  const t = useTranslations("ai.chat");
  const label = (key: string) => {
    const model = models.find((item) => item.value === key);
    if (model === undefined) return t.has(`tier.${key}`) ? t(`tier.${key}`) : key;
    const name = model.name ?? key;
    return model.multiplier === null
      ? name
      : t("modelCost", { name, times: String(model.multiplier) });
  };
  const called = t(models.length > 0 ? "modelLabel" : "tierLabel");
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
      {/* The title keeps its room at every width (the list of conversations beside it leaves little on a tablet): what
          does not fit next to it goes to a second line, and a title longer than the row shows whole on hover */}
      <h2
        className="m-0 min-w-0 flex-1 basis-48 truncate text-base font-semibold"
        title={title}
        data-testid="chat-title"
      >
        {title}
      </h2>
      {meter}
      {share}
      {readOnly ? null : tiers.length > 1 ? (
        <span className="flex min-w-0 items-center gap-1">
          <Select
            label={called}
            value={tier}
            onValueChange={onTier}
            options={tiers.map((key) => ({ value: key, label: label(key) }))}
            disabled={busy}
            className="w-auto"
          />
          {models.some((model) => model.multiplier !== null) ? (
            <InfoTip label={t("modelCostWhy")} help={t("modelHelp")} />
          ) : null}
        </span>
      ) : (
        <span className="text-sm text-muted" data-testid="chat-tier">
          {label(tier)}
        </span>
      )}
    </header>
  );
}
