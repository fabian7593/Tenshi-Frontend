"use client";

import { FlaskConical, Undo2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button, Card, CardContent, InlineAlert } from "@/components/ui";
import type { PromptRights } from "../access";
import type { VersionResult } from "../results-rules";
import type { PromptDetail } from "../rules";
import type { Change } from "./change-dialog";
import { ResultsTable } from "./results-table";

/** Who answers now: the version of everybody and the one on trial, how each one does, and the buttons to decide. */
export function NowCard({
  prompt,
  results,
  credits,
  rights,
  onChange,
  onTest,
}: {
  prompt: PromptDetail;
  results: readonly VersionResult[] | null;
  credits: boolean;
  rights: PromptRights;
  onChange: (change: Change) => void;
  /** Opens the window of the test, to change the part of the people it reaches. */
  onTest: (version: number) => void;
}) {
  const t = useTranslations("aiPrompts.now");
  const { active, previous, test } = prompt;
  return (
    <Card data-testid="prompt-now">
      <CardContent className="flex flex-col gap-4">
        <h2 className="m-0 text-base font-semibold">{t("title")}</h2>
        {active === null ? (
          <InlineAlert tone="warning">{t("nobody")}</InlineAlert>
        ) : (
          <>
            <p className="m-0 text-sm" data-testid="prompt-now-text">
              {test === null
                ? t("one", { version: active })
                : test.percent === null
                  ? t("group", { version: active, test: test.version })
                  : t("share", { version: active, test: test.version, percent: test.percent })}
            </p>
            <ResultsTable prompt={prompt} results={results} credits={credits} />
          </>
        )}
        {rights.publish ? (
          <div className="flex flex-wrap gap-2 empty:hidden">
            {test === null ? null : (
              <>
                <Button
                  variant="primary"
                  onClick={() => {
                    onChange({ kind: "publish", version: test.version });
                  }}
                  data-testid="prompt-publish-test"
                >
                  {t("publish", { version: test.version })}
                </Button>
                {test.percent === null ? null : (
                  <Button
                    onClick={() => {
                      onTest(test.version);
                    }}
                    data-testid="prompt-change-test"
                  >
                    <FlaskConical aria-hidden="true" />
                    {t("changeTest")}
                  </Button>
                )}
                <Button
                  onClick={() => {
                    onChange({ kind: "stop", version: test.version });
                  }}
                  data-testid="prompt-stop"
                >
                  {t("stop")}
                </Button>
              </>
            )}
            {previous === null ? null : (
              <Button
                onClick={() => {
                  onChange({ kind: "back", version: previous });
                }}
                data-testid="prompt-back"
              >
                <Undo2 aria-hidden="true" />
                {t("back", { version: previous })}
              </Button>
            )}
          </div>
        ) : (
          <p className="m-0 text-[13px] text-muted">{t("readOnly")}</p>
        )}
      </CardContent>
    </Card>
  );
}
