"use client";

import { Lock } from "lucide-react";
import { useTranslations } from "next-intl";
import { Switch } from "@/components/ui";
import {
  canTurnOff,
  isOpen,
  type KnowledgeChoice,
  type KnowledgeKind,
  type KnowledgeView,
} from "../knowledge-rules";

/**
 * What the AI may use, one switch for each of [kinds], the same in the chat, an agent and what runs by itself. A kind the
 * company decides shows a lock; the last one on cannot be turned off.
 */
export function KnowledgeSwitches({
  view,
  kinds,
  choice,
  onChoose,
  busy = false,
  testId,
}: {
  view: KnowledgeView;
  kinds: readonly KnowledgeKind[];
  choice: KnowledgeChoice;
  onChoose: (kind: KnowledgeKind, on: boolean) => void;
  busy?: boolean;
  testId: string;
}) {
  const t = useTranslations("ai.chat.knowledge");
  const wikipedia = view.webSource === "wikipedia";
  const bodyOf = (kind: KnowledgeKind): string => {
    if (kind === "app") return t(`kind.app.${view.appLevel}`);
    if (kind !== "web") return t(`kind.${kind}.body`);
    const body = t(wikipedia ? "kind.web.wikipedia" : "kind.web.body");
    return view.webCredits > 0 ? `${body} ${t("kind.web.cost", { count: view.webCredits })}` : body;
  };
  return (
    <ul className="m-0 flex list-none flex-col gap-3 p-0">
      {kinds.map((kind) => {
        const locked = !isOpen(view.rules[kind]);
        const title =
          kind === "web" && wikipedia ? t("kind.web.titleWikipedia") : t(`kind.${kind}.title`);
        return (
          <li key={kind} className="flex items-start gap-3" data-testid={`${testId}-${kind}`}>
            <Switch
              checked={choice[kind]}
              onCheckedChange={(on) => {
                onChoose(kind, on);
              }}
              label={title}
              disabled={busy || locked || !canTurnOff(choice, kind)}
            />
            <span className="flex min-w-0 flex-col">
              <span className="text-sm font-medium" aria-hidden>
                {title}
              </span>
              {locked ? (
                <span className="flex items-center gap-1 text-xs text-muted">
                  <Lock className="size-3 shrink-0" aria-hidden />
                  {view.scope === "company" ? t("lockedCompany") : t("lockedPlatform")}
                </span>
              ) : (
                <span className="text-xs text-muted">{bodyOf(kind)}</span>
              )}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
