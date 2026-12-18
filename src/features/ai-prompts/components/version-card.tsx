"use client";

import { FlaskConical, Pencil, Plus } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { useState } from "react";
import { Button, Card, CardContent, Tabs } from "@/components/ui";
import type { PromptRights } from "../access";
import { newBlanks, versionOf, type PromptDetail, type PromptVersion } from "../rules";
import { useVersionStory } from "../use-version-story";
import { BlanksWarning } from "./blanks-warning";
import { TextBox } from "./text-box";
import { VersionBadge } from "./version-badge";
import { VersionChanges } from "./version-changes";
import { VersionPreview } from "./version-preview";

/** One version: what changes in it, its whole text and a preview, with what can be done with it. */
export function VersionCard({
  prompt,
  version,
  rights,
  onWrite,
  onPublish,
  onTest,
}: {
  prompt: PromptDetail;
  version: PromptVersion;
  rights: PromptRights;
  /** Opens the editor: on the same draft, or on a new version that starts from this one. */
  onWrite: (draft: number | null) => void;
  onPublish: () => void;
  onTest: () => void;
}) {
  const t = useTranslations("aiPrompts.version");
  const format = useFormatter();
  const story = useVersionStory();
  const [tab, setTab] = useState("changes");
  const [values, setValues] = useState<Readonly<Record<string, string>>>({});
  const number = version.version;
  const usable =
    rights.publish &&
    version.state !== "archived" &&
    number !== prompt.active &&
    // The card above has the buttons of the one on trial
    number !== prompt.test?.version;
  const note = version.notes !== null && !version.fromApp ? version.notes : null;
  return (
    <Card className="min-w-0" data-testid="prompt-version">
      <CardContent className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="m-0 text-base font-semibold">{t("title", { version: number })}</h2>
          <VersionBadge prompt={prompt} version={version} />
          <span className="text-[13px] text-muted [overflow-wrap:anywhere]">
            {story(
              version,
              format.dateTime(new Date(version.at), { dateStyle: "medium", timeStyle: "short" }),
            )}
          </span>
        </div>
        {note === null ? null : (
          <p className="m-0 whitespace-pre-wrap text-sm [overflow-wrap:anywhere]">{note}</p>
        )}
        <div className="flex flex-wrap gap-2 empty:hidden">
          {version.state === "draft" && rights.edit ? (
            <Button
              onClick={() => {
                onWrite(number);
              }}
              data-testid="prompt-edit"
            >
              <Pencil aria-hidden="true" />
              {t("edit")}
            </Button>
          ) : null}
          {rights.create ? (
            <Button
              onClick={() => {
                onWrite(null);
              }}
              data-testid="prompt-write"
            >
              <Plus aria-hidden="true" />
              {t("write", { version: number })}
            </Button>
          ) : null}
          {usable && prompt.active !== null && prompt.test === null ? (
            <Button onClick={onTest} data-testid="prompt-try">
              <FlaskConical aria-hidden="true" />
              {t("test")}
            </Button>
          ) : null}
          {usable ? (
            <Button variant="primary" onClick={onPublish} data-testid="prompt-publish">
              {t("publish", { version: number })}
            </Button>
          ) : null}
        </div>
        {number === prompt.active ? null : (
          <BlanksWarning names={newBlanks(version.blanks, versionOf(prompt, prompt.active))} />
        )}
        <Tabs
          label={t("tabs.label", { version: number })}
          value={tab}
          onValueChange={setTab}
          items={[
            {
              value: "changes",
              label: t("tabs.changes"),
              content: <VersionChanges key={number} prompt={prompt} version={version} />,
            },
            {
              value: "text",
              label: t("tabs.text"),
              content: <TextBox label={t("tabs.text")} text={version.text} />,
            },
            {
              value: "preview",
              label: t("tabs.preview"),
              content: (
                <VersionPreview
                  key={number}
                  promptKey={prompt.key}
                  version={version}
                  values={values}
                  onValues={setValues}
                />
              ),
            },
          ]}
        />
      </CardContent>
    </Card>
  );
}
