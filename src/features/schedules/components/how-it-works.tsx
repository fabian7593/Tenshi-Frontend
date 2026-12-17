"use client";

import { useTranslations } from "next-intl";
import { Button, Card, CardContent } from "@/components/ui";
import type { Target } from "./schedule-dialog";

const STEPS = ["what", "when", "alone"] as const;
/** The ones offered to begin with. */
const EXAMPLES = 3;

/** For who has nothing scheduled: the three steps in words, and a few of their tasks and dashboards to begin with one click. */
export function HowItWorks({
  targets,
  onPick,
}: {
  targets: readonly Target[];
  onPick: (target: string) => void;
}) {
  const t = useTranslations("schedules.how");
  // The ones that ask nothing are the easiest ones to try
  const examples = targets.filter((target) => target.fields.length === 0).slice(0, EXAMPLES);
  return (
    <Card data-testid="schedule-how">
      <CardContent className="flex flex-col gap-5">
        <ol className="m-0 grid list-none gap-5 p-0 md:grid-cols-3">
          {STEPS.map((step, index) => (
            <li key={step} className="flex items-start gap-3">
              <span
                className="flex size-7 shrink-0 items-center justify-center rounded-full bg-accent-soft text-sm font-semibold text-accent"
                aria-hidden
              >
                {index + 1}
              </span>
              <div className="min-w-0">
                <h3 className="m-0 text-sm font-semibold">{t(`${step}.title`)}</h3>
                <p className="m-0 text-sm text-muted">{t(`${step}.text`)}</p>
              </div>
            </li>
          ))}
        </ol>
        {examples.length === 0 ? null : (
          <div className="flex flex-wrap items-center gap-2 border-t border-border pt-4">
            <span className="text-sm text-muted">{t("try")}</span>
            {examples.map((target) => (
              <Button
                key={`${target.kind}:${target.id}`}
                size="sm"
                variant="secondary"
                onClick={() => {
                  onPick(`${target.kind}:${target.id}`);
                }}
              >
                {target.title}
              </Button>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
