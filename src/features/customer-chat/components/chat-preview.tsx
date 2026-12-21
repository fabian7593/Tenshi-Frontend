"use client";

import { useTranslations } from "next-intl";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui";
import type { ChatSettings } from "../rules";
import { ChatPanel } from "./chat-panel";

/**
 * The chat as a visitor will see it, with the greeting and the color being written. Nothing can be typed here: to try it
 * for real, the page of its own (or the website, once the line is pasted).
 */
export function ChatPreview({
  settings,
  name,
  maxChars,
}: {
  settings: ChatSettings;
  name: string | null;
  maxChars: number;
}) {
  const t = useTranslations("customerChat.preview");
  const greeting = settings.greeting?.trim() ?? "";
  return (
    <Card data-testid="chat-preview">
      <CardHeader>
        <CardTitle>{t("title")}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <p className="m-0 text-sm text-muted">{t("body")}</p>
        <div className="h-[440px] overflow-hidden rounded-lg border border-border" inert>
          <ChatPanel
            heading="h3"
            frozen
            look={{
              name,
              greeting: greeting === "" ? null : greeting,
              color: settings.color,
              maxChars,
            }}
            turns={[
              { id: "q", from: "visitor", text: t("question") },
              { id: "a", from: "chat", text: t("answer") },
            ]}
            draft=""
            onDraft={() => undefined}
            onSend={() => undefined}
            writing={false}
            problem={null}
            email={{
              offered: false,
              sent: false,
              value: "",
              error: null,
              pending: false,
              onChange: () => undefined,
              onSubmit: () => undefined,
            }}
          />
        </div>
      </CardContent>
    </Card>
  );
}
