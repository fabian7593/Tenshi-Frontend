"use client";

import { ChevronDown, Library, Lock } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId, useState } from "react";
import { cn, Switch } from "@/components/ui";
import {
  KNOWLEDGE_KINDS,
  canTurnOff,
  isOpen,
  isShown,
  mixOf,
  type KnowledgeChoice,
  type KnowledgeKind,
  type KnowledgeView,
} from "../knowledge-rules";

/**
 * P12, what the chat uses (4c, d25): "Uses: Files first" over the box, and under it the files, the general knowledge and
 * the web, each with its switch. A kind the company decides shows a lock; the last kind on cannot be turned off; a kind
 * the platform or the plan does not have is not offered. The choice is kept on this device.
 */
export function KnowledgePicker({
  view,
  choice,
  onChoose,
  busy,
}: {
  view: KnowledgeView;
  choice: KnowledgeChoice;
  onChoose: (kind: KnowledgeKind, on: boolean) => void;
  busy: boolean;
}) {
  const t = useTranslations("ai.chat.knowledge");
  const [open, setOpen] = useState(false);
  const panel = useId();
  const mix = mixOf(choice);
  const name = mix.web ? t("plusWeb", { mix: t(`mix.${mix.name}`) }) : t(`mix.${mix.name}`);
  const kinds = KNOWLEDGE_KINDS.filter((kind) => isShown(view.rules[kind]));
  return (
    <>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panel}
        onClick={() => {
          setOpen((now) => !now);
        }}
        className="inline-flex min-h-9 items-center gap-1.5 rounded-md px-2 text-sm hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-accent"
        data-testid="chat-knowledge"
      >
        <Library className="size-4 shrink-0 text-accent" aria-hidden />
        <span>{t("uses", { mix: name })}</span>
        <ChevronDown
          className={cn("size-4 shrink-0 transition-transform", open ? "rotate-180" : "")}
          aria-hidden
        />
      </button>
      <div
        id={panel}
        hidden={!open}
        className="order-last basis-full rounded-lg border border-border bg-surface p-3"
        data-testid="chat-knowledge-panel"
      >
        <ul className="m-0 flex list-none flex-col gap-3 p-0">
          {kinds.map((kind) => {
            const rule = view.rules[kind];
            const locked = !isOpen(rule);
            const title = t(`kind.${kind}.title`);
            return (
              <li
                key={kind}
                className="flex items-start gap-3"
                data-testid={`chat-knowledge-${kind}`}
              >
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
                    <span className="text-xs text-muted">
                      {kind === "web" && view.webCredits > 0
                        ? t("kind.web.cost", { count: view.webCredits })
                        : t(`kind.${kind}.body`)}
                    </span>
                  )}
                </span>
              </li>
            );
          })}
        </ul>
        <p className="m-0 mt-3 text-xs text-muted">{t("needOne")}</p>
      </div>
    </>
  );
}
