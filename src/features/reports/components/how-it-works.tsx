"use client";

import Link from "@/components/ui/link";
import { useTranslations } from "next-intl";
import { Card, CardContent } from "@/components/ui";

/** The three steps of a report in words: choose or make one, run it, and where its result is. */
export function HowItWorks({ canSchedule }: { canSchedule: boolean }) {
  const t = useTranslations("reports.boards.how");
  const steps = ["pick", "run", canSchedule ? "alone" : "find"] as const;
  return (
    <Card data-testid="report-how">
      <CardContent>
        <h2 className="sr-only">{t("title")}</h2>
        <ol className="m-0 grid list-none gap-5 p-0 md:grid-cols-3">
          {steps.map((step, index) => (
            <li key={step} className="flex items-start gap-3">
              <span
                className="flex size-7 shrink-0 items-center justify-center rounded-full bg-accent-soft text-sm font-semibold text-accent"
                aria-hidden
              >
                {index + 1}
              </span>
              <div className="min-w-0">
                <h3 className="m-0 text-sm font-semibold">{t(`${step}.title`)}</h3>
                <p className="m-0 text-sm text-muted">
                  {t.rich(`${step}.text`, {
                    link: (words) => (
                      <Link href="/schedules" className="text-accent underline">
                        {words}
                      </Link>
                    ),
                  })}
                </p>
              </div>
            </li>
          ))}
        </ol>
      </CardContent>
    </Card>
  );
}
