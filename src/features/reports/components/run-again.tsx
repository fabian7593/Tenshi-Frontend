"use client";

import { Play } from "lucide-react";
import { useTranslations } from "next-intl";
import { Suspense, use } from "react";
import { Button } from "@/components/ui";
import { useMoment } from "@/lib/i18n/use-moment";
import type { BoardAnswers } from "./board-grid";

/** "Run now" of an open report: its charts are read again, and beside it the time of the data that is on the screen. */
export function RunAgain({
  answers,
  running,
  onRun,
}: {
  answers: Promise<BoardAnswers>;
  running: boolean;
  onRun: () => void;
}) {
  const t = useTranslations("reports.screen");
  const waiting = <span>{t("running")}</span>;
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
      <Button loading={running} onClick={onRun} data-testid="board-run">
        <Play aria-hidden />
        {t("run")}
      </Button>
      <p className="m-0 text-sm text-muted" role="status" data-testid="board-ran-at">
        {running ? (
          waiting
        ) : (
          <Suspense fallback={waiting}>
            <RanAt answers={answers} />
          </Suspense>
        )}
      </p>
    </div>
  );
}

function RanAt({ answers }: { answers: Promise<BoardAnswers> }) {
  const t = useTranslations("reports.screen");
  const moment = useMoment();
  const read = use(answers);
  if (!read.ok) return null;
  return <>{t("ranAt", { time: moment(read.at, { timeStyle: "medium" }) })}</>;
}
