"use client";

import { useFormatter, useTranslations } from "next-intl";
import { InlineAlert } from "@/components/ui";

export interface PreviewSummary {
  rows_checked: number;
  complete: boolean;
  good_rows: number;
  failed_rows: number;
  missing: readonly string[];
  problems: readonly { line: number; errors: readonly string[] }[];
}

/** Step 3: what the import would do, before anything is saved: the good rows, and the wrong ones with why. */
export function StepPreview({ preview }: { preview: PreviewSummary }) {
  const t = useTranslations("imports.preview");
  const format = useFormatter();
  if (preview.missing.length > 0) return <InlineAlert tone="warning">{t("missing")}</InlineAlert>;
  return (
    <div className="flex flex-col gap-4">
      <InlineAlert
        tone={
          preview.good_rows === 0 ? "danger" : preview.failed_rows === 0 ? "success" : "warning"
        }
      >
        {preview.good_rows === 0
          ? t("noneGood")
          : t("summary", { good: preview.good_rows, failed: preview.failed_rows })}
      </InlineAlert>
      {preview.complete ? null : (
        <p className="text-[13px] text-muted">
          {t("partial", { rows: format.number(preview.rows_checked) })}
        </p>
      )}
      {preview.problems.length === 0 ? null : (
        <section aria-labelledby="import-problems" className="flex flex-col gap-2">
          <h3 id="import-problems" className="text-sm font-semibold">
            {t("problemsTitle")}
          </h3>
          <ul className="m-0 flex max-h-72 list-none flex-col divide-y divide-border overflow-y-auto rounded-md border border-border p-0">
            {preview.problems.map((problem) => (
              <li key={problem.line} className="flex flex-col gap-0.5 px-3 py-2 text-sm">
                <span className="font-medium">{t("line", { line: problem.line })}</span>
                <span className="text-muted">{problem.errors.join(" · ")}</span>
              </li>
            ))}
          </ul>
          {preview.failed_rows > preview.problems.length ? (
            <p className="text-[13px] text-muted">
              {t("more", { count: preview.failed_rows - preview.problems.length })}
            </p>
          ) : null}
        </section>
      )}
      {preview.failed_rows > 0 && preview.good_rows > 0 ? (
        <p className="text-[13px] text-muted">{t("skipped")}</p>
      ) : null}
    </div>
  );
}
