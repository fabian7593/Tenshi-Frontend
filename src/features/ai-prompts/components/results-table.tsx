"use client";

import { useFormatter, useTranslations } from "next-intl";
import { InfoTip, InlineAlert } from "@/components/ui";
import { ENOUGH_VOTES, isEarly, RESULT_DAYS, type VersionResult } from "../results-rules";
import { sharesOf, type PromptRow } from "../rules";

const CELL = "px-2 py-2.5 align-top first:pl-0 last:pr-0";

/** How the version that answers and the one on trial do, one under the other: the same numbers for both. */
export function ResultsTable({
  prompt,
  results,
  credits,
}: {
  prompt: PromptRow;
  /** `null`: the numbers cannot be read now. */
  results: readonly VersionResult[] | null;
  /** The app has credits: without them nothing is said of what an answer spends. */
  credits: boolean;
}) {
  const t = useTranslations("aiPrompts.results");
  const format = useFormatter();
  const shares = sharesOf(prompt);
  const rows = [
    { version: prompt.active, share: shares.active },
    { version: prompt.test?.version ?? null, share: shares.test },
  ].flatMap(({ version, share }) =>
    version === null
      ? []
      : [{ version, share, result: results?.find((item) => item.version === version) }],
  );
  const percent = (value: number) =>
    format.number(value / 100, { style: "percent", maximumFractionDigits: 0 });
  // "1.8 sec", "1,8 s": the unit as each language writes it. A faster answer than a tenth is not "0"
  const seconds = (ms: number) =>
    format.number(Math.max(0.1, ms / 1000), {
      style: "unit",
      unit: "second",
      unitDisplay: "short",
      maximumFractionDigits: 1,
    });
  return (
    <div className="flex flex-col gap-3">
      <p className="m-0 flex items-center gap-1.5 text-[13px] font-medium text-muted">
        {t("title", { days: RESULT_DAYS })}
        <InfoTip
          label={t("helpLabel")}
          help={t(credits ? "help" : "helpPlain")}
          example={t("helpExample")}
          exampleLabel={t("example")}
        />
      </p>
      <table className="w-full border-collapse text-left text-sm" data-testid="prompt-results">
        <thead>
          <tr className="border-b border-border text-[13px] text-muted">
            <th scope="col" className={`${CELL} font-medium`}>
              {t("version")}
            </th>
            <th scope="col" className={`${CELL} font-medium`}>
              {t("useful")}
            </th>
            {credits ? (
              <th scope="col" className={`${CELL} font-medium`}>
                {t("credits")}
              </th>
            ) : null}
            <th scope="col" className={`${CELL} font-medium`}>
              {t("time")}
            </th>
          </tr>
        </thead>
        <tbody className="tabular-nums">
          {rows.map(({ version, share, result }) => (
            <tr key={version} className="border-b border-border last:border-b-0">
              <th scope="row" className={`${CELL} font-semibold`}>
                {t("v", { version })}
                <span className="block text-[13px] font-normal text-muted">
                  {share === null ? t("group") : t("share", { share: percent(share) })}
                </span>
                {results === null ? null : (
                  <span className="block text-[13px] font-normal text-muted">
                    {t("answers", { count: result?.answers ?? 0 })}
                  </span>
                )}
              </th>
              <td className={CELL}>
                {result?.usefulPercent == null ? (
                  <span className="text-muted">{t("noVotes")}</span>
                ) : (
                  <>
                    {percent(result.usefulPercent)}
                    <span className="block text-[13px] text-muted">
                      {t("votes", { count: result.votes })}
                    </span>
                  </>
                )}
              </td>
              {credits ? (
                <td className={CELL}>
                  {result?.creditsEach == null
                    ? "—"
                    : format.number(result.creditsEach, { maximumFractionDigits: 1 })}
                </td>
              ) : null}
              <td className={CELL}>
                {result?.averageMs == null ? "—" : seconds(result.averageMs)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {results === null ? (
        <InlineAlert tone="warning">{t("unavailable")}</InlineAlert>
      ) : prompt.test !== null && isEarly(rows.map((row) => row.result)) ? (
        <p className="m-0 text-[13px] text-muted">{t("early", { votes: ENOUGH_VOTES })}</p>
      ) : null}
    </div>
  );
}
