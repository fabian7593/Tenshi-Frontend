"use client";

import { ChevronDown, Library } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId, useState } from "react";
import { cn } from "@/components/ui";
import {
  KNOWLEDGE_KINDS,
  isShown,
  mixOf,
  type KnowledgeChoice,
  type KnowledgeKind,
  type KnowledgeView,
} from "../knowledge-rules";
import { KnowledgeSwitches } from "./knowledge-switches";

/**
 * P12, what the chat uses (4c, d25): "Uses: Files first + the app" over the box, and under it the files, the general
 * knowledge, the web and the app (5b), each with its switch. A kind the company decides shows a lock; the last kind on cannot be turned off; a kind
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
  const name = mix.extras.reduce(
    (text, extra) =>
      extra === "web" && view.webSource === "wikipedia"
        ? t("plus.wikipedia", { mix: text })
        : t(`plus.${extra}`, { mix: text }),
    mix.name === "onlyWeb" && view.webSource === "wikipedia"
      ? t("mix.onlyWikipedia")
      : t(`mix.${mix.name}`),
  );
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
        <KnowledgeSwitches
          view={view}
          kinds={kinds}
          choice={choice}
          onChoose={onChoose}
          busy={busy}
          testId="chat-knowledge"
        />
        <p className="m-0 mt-3 text-xs text-muted">{t("needOne")}</p>
      </div>
    </>
  );
}
