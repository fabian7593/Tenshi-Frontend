"use client";

import { FileText, MessageSquare, Sparkles } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useMemo, useState, type ReactNode } from "react";
import { PaletteSearchProvider } from "@/components/shell";
import type { CommandFound, CommandGroup, CommandItem } from "@/components/ui";
import { FileReader, offerQuestion, type FileRef } from "@/features/ai";
import { countOf, type Found, type SearchSetup } from "../rules";
import { useAiSearch, type Asked } from "../use-ai-search";

type Translate = ReturnType<typeof useTranslations<"aiSearch">>;

/** What the row "Ask the AI" says under the question: where it looks and what it costs, as far as it is known. */
function costLine({ sources, cost }: SearchSetup, t: Translate): string {
  const place = sources ? "sources" : "chat";
  if (cost === "free") return t(`${place}.free`);
  return cost === "paid" ? t(`${place}.paid`) : t(`${place}.about`, { credits: cost });
}

function groupsOf(found: Found, { byMeaning }: SearchSetup, t: Translate, go: Going) {
  const groups: CommandGroup[] = [
    {
      id: "ai-sources",
      heading: byMeaning ? t("inSourcesByMeaning") : t("inSources"),
      items: found.sources.map((source) => ({
        id: `source-${String(source.id)}`,
        label: source.name,
        detail: source.text,
        icon: FileText,
        run: () => {
          go.read({ id: source.id, conversationId: null, name: source.name });
        },
      })),
    },
    {
      id: "ai-conversations",
      heading: t("inConversations"),
      items: found.conversations.map((conversation) => ({
        id: `conversation-${conversation.id}`,
        label: conversation.title,
        detail:
          conversation.sharedBy === null
            ? conversation.text
            : t("sharedBy", { name: conversation.sharedBy, text: conversation.text }),
        icon: MessageSquare,
        run: () => {
          go.to(`/ai/chat/${encodeURIComponent(conversation.id)}`);
        },
      })),
    },
  ];
  return groups.filter((group) => group.items.length > 0);
}

interface Going {
  to: (href: string) => void;
  read: (file: FileRef) => void;
}

function foundOf({ setup, question, written, first, looked }: Asked, t: Translate, go: Going) {
  const ask: CommandItem = {
    id: "ai-ask",
    label: t("ask", { question }),
    detail: costLine(setup, t),
    icon: Sparkles,
    run: () => {
      offerQuestion(written);
      go.to("/ai/chat");
    },
  };
  const result = looked !== null && looked !== "looking" ? looked : null;
  const found = result?.kind === "found" ? result.found : null;
  const count = found === null ? 0 : countOf(found);
  return {
    top: setup.ask && first ? [ask] : [],
    groups: [
      ...(setup.ask && !first ? [{ id: "ai-ask", heading: t("askHeading"), items: [ask] }] : []),
      ...(found === null ? [] : groupsOf(found, setup, t, go)),
    ],
    note:
      looked === "looking"
        ? t("looking")
        : result?.kind === "busy"
          ? t("busy")
          : found !== null && count === 0
            ? t("nothing")
            : null,
    heard: count === 0 ? null : t("count", { count }),
    empty: setup.search === "not_in_plan" ? t("notInPlan") : null,
  } satisfies CommandFound;
}

/**
 * The AI in Ctrl+K: "Ask the AI" over the screens, and under them what is about the words in the sources and in the
 * conversations of the person. It goes around the shell; the screens of the palette never wait for it. Searching is free:
 * only the answer of the AI uses credits. [scope] is whom the page was drawn for.
 */
export function AiSearch({ scope, children }: { scope: string; children: ReactNode }) {
  const t = useTranslations("aiSearch");
  const router = useRouter();
  const { onOpen, onQuery, asked } = useAiSearch(scope);
  const [file, setFile] = useState<FileRef | null>(null);
  const palette = useMemo(
    () => ({
      onOpen,
      onQuery,
      found:
        asked === null
          ? null
          : foundOf(asked, t, {
              to: (href) => {
                router.push(href);
              },
              read: setFile,
            }),
    }),
    [onOpen, onQuery, asked, t, router],
  );
  return (
    <PaletteSearchProvider value={palette}>
      {children}
      {file === null ? null : (
        <FileReader
          file={file}
          onClose={() => {
            setFile(null);
          }}
        />
      )}
    </PaletteSearchProvider>
  );
}
