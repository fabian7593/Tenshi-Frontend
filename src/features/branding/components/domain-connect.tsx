"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { Button, InlineAlert, Stepper } from "@/components/ui";
import { useErrorText } from "@/lib/api-error/use-error-text";
import { shortNameOf, type DomainState, type DomainView } from "../domain-rules";
import { DomainRecords, DomainResults } from "./domain-records";
import { useAutoCheck } from "./use-auto-check";

/** The three steps of the domain: where the person is. */
export function DomainSteps({ current }: { current: 0 | 1 | 2 }) {
  const t = useTranslations("branding.domain.steps");
  return (
    <Stepper
      label={t("label")}
      current={current}
      steps={(["write", "records", "check"] as const).map((id) => ({ id, label: t(id) }))}
    />
  );
}

/** The two records with what providers ask for them. */
export function DomainRecordsHelp({ domain, records }: Pick<DomainView, "domain" | "records">) {
  const t = useTranslations("branding.domain.records");
  const short = shortNameOf(domain ?? "");
  return (
    <div className="flex flex-col gap-3">
      <DomainRecords records={records} />
      <ul className="m-0 flex list-none flex-col gap-1 p-0 text-[13px] text-muted">
        <li>{t("shortName", { cname: short, txt: `_tenshi-verify.${short}` })}</li>
        <li>{t("cloudflare")}</li>
      </ul>
    </div>
  );
}

/**
 * Steps two and three, one at a time: create the two records, then check them. The check says what it found in each
 * record and repeats by itself for a few minutes, so nobody has to press again and again; the button stays there.
 */
export function DomainConnect({
  view,
  last,
  checking,
  check,
  change,
}: {
  view: DomainView;
  /** What the last check answered. */
  last: DomainState | null;
  checking: boolean;
  check: () => void;
  /** Writes another domain; missing for a domain that already worked (it is removed instead). */
  change?: () => void;
}) {
  const t = useTranslations("branding.domain");
  const errors = useErrorText();
  const failed = view.status === "failed";
  const [step, setStep] = useState<"records" | "check">("records");
  useAutoCheck(step === "check" || failed, check);
  const results = (
    <div className="flex flex-col gap-3">
      {last?.view === undefined ? null : (
        <InlineAlert tone="danger">{errors.text(last.view)}</InlineAlert>
      )}
      {last?.check === undefined ? null : <DomainResults check={last.check} />}
      <p className="m-0 text-[13px] text-muted">{t("check.wait")}</p>
    </div>
  );
  if (failed)
    return (
      <div className="flex flex-col gap-4">
        <InlineAlert tone="danger">
          <strong className="block font-semibold">
            {t("failed.title", { domain: view.domain ?? "" })}
          </strong>
          {t("failed.body")}
        </InlineAlert>
        <DomainRecordsHelp domain={view.domain} records={view.records} />
        {results}
        <Button variant="primary" loading={checking} onClick={check} className="self-start">
          {t("check.now")}
        </Button>
      </div>
    );
  return (
    <div className="flex flex-col gap-4">
      <DomainSteps current={step === "records" ? 1 : 2} />
      <p className="m-0 text-sm">
        {t(step === "records" ? "records.body" : "check.body", { domain: view.domain ?? "" })}
      </p>
      {step === "records" ? (
        <DomainRecordsHelp domain={view.domain} records={view.records} />
      ) : (
        results
      )}
      <div className="flex flex-wrap gap-2">
        {step === "records" ? (
          <>
            <Button
              variant="primary"
              onClick={() => {
                setStep("check");
                check();
              }}
            >
              {t("records.done")}
            </Button>
            {change === undefined ? null : (
              <Button variant="ghost" onClick={change}>
                {t("change")}
              </Button>
            )}
          </>
        ) : (
          <>
            <Button variant="primary" loading={checking} onClick={check}>
              {t("check.now")}
            </Button>
            <Button
              variant="ghost"
              onClick={() => {
                setStep("records");
              }}
            >
              {t("records.show")}
            </Button>
          </>
        )}
      </div>
    </div>
  );
}
