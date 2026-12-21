"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { Tabs } from "@/components/ui";
import type { ChatView, ConversationPage } from "../rules";
import { ChatPreview } from "./chat-preview";
import { Conversations } from "./conversations";
import { InstallCard } from "./install-card";
import { SettingsForm } from "./settings-form";
import { UsageCard } from "./usage-card";

/**
 * The chat for the customers of the company, in two tabs so that it never gets crowded: "Set up" (the form with its
 * live preview, the line for the website and the month) and "Conversations" (what the visitors asked).
 */
export function ChatScreen({
  initial,
  conversations,
  name,
  webOrigin,
}: {
  initial: ChatView;
  conversations: ConversationPage | null;
  /** The name the visitors read at the top of the chat. */
  name: string | null;
  webOrigin: string;
}) {
  const t = useTranslations("customerChat");
  const [view, setView] = useState(initial);
  const [settings, setSettings] = useState(initial.settings);
  const changed = (next: ChatView) => {
    setView(next);
    setSettings(next.settings);
  };
  return (
    <Tabs
      label={t("tabs")}
      defaultValue="setup"
      items={[
        {
          value: "setup",
          label: t("tab.setup"),
          content: (
            <div className="grid gap-6 pt-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
              <div className="flex min-w-0 flex-col gap-6">
                <SettingsForm
                  view={view}
                  settings={settings}
                  onChange={setSettings}
                  onSaved={changed}
                />
                <InstallCard
                  view={view}
                  webOrigin={webOrigin}
                  onChanged={(next) => {
                    // A new line changes only the key: what is being written stays
                    setView(next);
                    setSettings((draft) => ({ ...draft, publicKey: next.settings.publicKey }));
                  }}
                  onSeen={setView}
                  onWebsiteAdded={(next, website) => {
                    setView(next);
                    setSettings((draft) => ({
                      ...draft,
                      origins: [...new Set([...draft.origins, website])],
                    }));
                  }}
                />
              </div>
              <div className="flex min-w-0 flex-col gap-6">
                <UsageCard view={view} />
                <ChatPreview
                  settings={settings}
                  name={name}
                  maxChars={view.limits.maxMessageChars}
                />
              </div>
            </div>
          ),
        },
        {
          value: "conversations",
          label: t("tab.conversations"),
          content: (
            <div className="pt-4">
              <Conversations first={conversations} keepDays={view.limits.keepDays} />
            </div>
          ),
        },
      ]}
    />
  );
}
