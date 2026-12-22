"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { Button, Card, CardContent, cn } from "@/components/ui";
import { useMoment } from "@/lib/i18n/use-moment";
import type { PromptDetail } from "../rules";
import { useVersionStory } from "../use-version-story";
import { VersionBadge } from "./version-badge";

/** The versions shown at first: the last ones are the ones people look for. */
const SHOWN = 6;

/** Every version of a prompt, the newest first. Choosing one shows it at the side. */
export function VersionList({
  prompt,
  chosen,
  onChoose,
}: {
  prompt: PromptDetail;
  chosen: number;
  onChoose: (version: number) => void;
}) {
  const t = useTranslations("aiPrompts.versions");
  const moment = useMoment();
  const story = useVersionStory();
  const [all, setAll] = useState(false);
  const hidden = prompt.versions.length - SHOWN;
  // The one being seen is never hidden, however old it is
  const rows = prompt.versions.filter(
    (item, index) => all || index < SHOWN || item.version === chosen,
  );
  return (
    <Card className="min-w-0 self-start">
      <CardContent className="flex flex-col gap-3 p-3">
        <h2 className="m-0 px-2 pt-2 text-base font-semibold">{t("title")}</h2>
        <ul className="m-0 flex list-none flex-col gap-1 p-0" data-testid="prompt-versions">
          {rows.map((item) => {
            const note = item.notes !== null && !item.fromApp ? item.notes : null;
            return (
              <li key={item.version}>
                <button
                  type="button"
                  aria-current={item.version === chosen ? "true" : undefined}
                  onClick={() => {
                    onChoose(item.version);
                  }}
                  className={cn(
                    "flex min-h-11 w-full flex-col gap-0.5 rounded-md border px-3 py-2 text-left text-sm transition-colors duration-[var(--duration)] hover:bg-surface-hover",
                    item.version === chosen ? "border-accent" : "border-transparent",
                  )}
                >
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold">{t("v", { version: item.version })}</span>
                    <VersionBadge prompt={prompt} version={item} />
                  </span>
                  {note === null ? null : (
                    <span className="line-clamp-2 [overflow-wrap:anywhere]">{note}</span>
                  )}
                  <span className="text-[13px] text-muted [overflow-wrap:anywhere]">
                    {story(item, moment(item.at, { dateStyle: "medium" }))}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
        {hidden > 0 && !all ? (
          <Button
            variant="ghost"
            size="sm"
            className="min-h-10"
            onClick={() => {
              setAll(true);
            }}
          >
            {t("all", { count: prompt.versions.length })}
          </Button>
        ) : null}
      </CardContent>
    </Card>
  );
}
