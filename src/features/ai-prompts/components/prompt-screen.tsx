"use client";

import { PencilLine } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Button, EmptyState } from "@/components/ui";
import type { PromptRights } from "../access";
import type { VersionResult } from "../results-rules";
import { firstLook, versionOf, type PromptDetail } from "../rules";
import { ChangeDialog, type Change } from "./change-dialog";
import { NowCard } from "./now-card";
import { TestDialog } from "./test-dialog";
import { VersionCard } from "./version-card";
import { VersionEditor, type Writing } from "./version-editor";
import { VersionList } from "./version-list";

/** P19, one prompt: who answers now and how each version does, the history at the left and the version chosen. */
export function PromptScreen({
  prompt,
  results,
  credits,
  companies,
  rights,
  person,
}: {
  prompt: PromptDetail;
  results: readonly VersionResult[] | null;
  credits: boolean;
  companies: boolean;
  rights: PromptRights;
  person: string;
}) {
  const t = useTranslations("aiPrompts.page");
  const [chosen, setChosen] = useState<number | null>(null);
  const [writing, setWriting] = useState<Writing | null>(null);
  const [change, setChange] = useState<Change | null>(null);
  const [testing, setTesting] = useState<number | null>(null);
  const version = versionOf(prompt, chosen) ?? firstLook(prompt);

  const editor =
    writing === null ? null : (
      <VersionEditor
        key={String(writing.draft)}
        prompt={prompt}
        writing={writing}
        person={person}
        onClose={() => {
          setWriting(null);
        }}
        onSaved={(saved) => {
          setChosen(saved);
          setWriting(null);
        }}
      />
    );
  if (version === undefined)
    return (
      editor ?? (
        <EmptyState
          icon={PencilLine}
          title={t("emptyTitle")}
          description={t("emptyBody")}
          action={
            rights.create ? (
              <Button
                variant="primary"
                onClick={() => {
                  setWriting({ draft: null, base: null });
                }}
                data-testid="prompt-write"
              >
                {t("writeFirst")}
              </Button>
            ) : undefined
          }
        />
      )
    );
  return (
    <div className="flex flex-col gap-5">
      <NowCard
        prompt={prompt}
        results={results}
        credits={credits}
        rights={rights}
        onChange={setChange}
        onTest={setTesting}
      />
      <div className="grid gap-5 lg:grid-cols-[17rem_minmax(0,1fr)]">
        <VersionList
          prompt={prompt}
          chosen={version.version}
          onChoose={(number) => {
            setChosen(number);
            setWriting(null);
          }}
        />
        {editor ?? (
          <VersionCard
            prompt={prompt}
            version={version}
            rights={rights}
            onWrite={(draft) => {
              setChosen(version.version);
              setWriting({ draft, base: version.version });
            }}
            onPublish={() => {
              setChange({ kind: "publish", version: version.version });
            }}
            onTest={() => {
              setTesting(version.version);
            }}
          />
        )}
      </div>
      <ChangeDialog
        prompt={prompt}
        change={change}
        companies={companies}
        onClose={() => {
          setChange(null);
        }}
      />
      {testing === null ? null : (
        <TestDialog
          prompt={prompt}
          version={testing}
          onClose={() => {
            setTesting(null);
          }}
        />
      )}
    </div>
  );
}
