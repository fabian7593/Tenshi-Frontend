"use client";

import { Clock, FileCheck2 } from "lucide-react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useEffect, useId, useState } from "react";
import { Button, CopyField, FileUpload, InlineAlert } from "@/components/ui";
import { formatBytes } from "@/lib/i18n/format";
import { cancelPaymentAction } from "../actions/payments";
import type { ProofView } from "../payment-list-rules";
import type { ManualInstructions } from "../payment-rules";
import {
  DEFAULT_PROOF_LIMITS,
  proofAcceptOf,
  type ProofLimits,
  hasPreview,
  proofProblemOf,
} from "../proof-rules";
import type { CancelEnd } from "../state";
import { uploadProofFile } from "./proof-upload";

type Phase = "choose" | "sending" | "failed";

/**
 * A picture of the file chosen, as a small thumbnail (a PDF has none). It is read as a data address, so nothing is left to
 * free. The parent gives it a key per file, so a new file starts clean.
 */
function Preview({ file }: { file: File }) {
  const t = useTranslations("billing.manual");
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!hasPreview(file.type) || typeof FileReader === "undefined") return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") setUrl(reader.result);
    };
    reader.readAsDataURL(file);
    return () => {
      reader.onload = null;
      if (reader.readyState === 1) reader.abort();
    };
  }, [file]);
  if (url === null) return null;
  return (
    // A local picture of the file the person just chose: not a page asset, so no optimizer
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={url}
      alt={t("previewAlt", { name: file.name })}
      className="max-h-48 w-auto max-w-full self-start rounded-md border border-border object-contain"
      data-testid="proof-preview"
    />
  );
}

/**
 * Paying by hand (a bank transfer, SINPE Movil...): the instructions of the backend with a copy button on each value, the
 * receipt upload (type and size checked here, the backend checks again; a preview, progress and a retry that keeps the
 * file), the state "in review" with the time the project promises, and a way to cancel while nothing was decided. The
 * payment is a success only when an admin approves it and the backend says `succeeded`: nothing here says "paid".
 */
export function ManualPayment({
  paymentId,
  instructions,
  proofs,
  reviewHours,
  proofLimits = DEFAULT_PROOF_LIMITS,
  onCanceled,
}: {
  paymentId: number;
  instructions: ManualInstructions;
  proofs: readonly ProofView[];
  /** How long the project takes to review a receipt, in hours (`PAYMENTS.MANUAL_REVIEW_HOURS`); 0 promises no time. */
  reviewHours: number;
  /** What a receipt may be (`billing.proof_max_bytes` and `billing.proof_types` of the capabilities). */
  proofLimits?: ProofLimits;
  /** After the person canceled: how the payment really ended (it may be charged already). */
  onCanceled: (end: CancelEnd) => void;
}) {
  const t = useTranslations("billing.manual");
  const base = useId();
  const format = useFormatter();
  const locale = useLocale();
  const sizeText = (bytes: number) => formatBytes(bytes, locale);
  const router = useRouter();
  const [file, setFile] = useState<File | null>(null);
  const [phase, setPhase] = useState<Phase>("choose");
  const [progress, setProgress] = useState(0);
  const [failure, setFailure] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [canceling, setCanceling] = useState(false);
  const [cancelFailed, setCancelFailed] = useState(false);

  const latest: ProofView | null = proofs[proofs.length - 1] ?? null;
  const rejected = latest !== null && latest.status === "rejected" && !sent;
  const inReview = sent || (latest !== null && latest.status !== "rejected");

  const label =
    instructions.fields.find((field) => field.key === "label")?.value ?? instructions.method;
  const note = instructions.fields.find((field) => field.key === "instructions")?.value ?? null;
  const copyable = instructions.fields.filter(
    (field) => field.key !== "label" && field.key !== "instructions",
  );
  const fieldName = (key: string): string =>
    t.has(`fields.${key}`) ? t(`fields.${key}`) : key.replaceAll("_", " ");

  const choose = (files: File[]) => {
    const picked = files[0];
    if (picked === undefined) return;
    setFailure(null);
    setPhase("choose");
    setProgress(0);
    const problem = proofProblemOf(picked, proofLimits);
    if (problem !== null) {
      setFile(null);
      setFailure(t(`problem.${problem}`));
      return;
    }
    setFile(picked);
  };

  const send = async () => {
    if (file === null || phase === "sending") return;
    setPhase("sending");
    setFailure(null);
    setProgress(0);
    const result = await uploadProofFile(paymentId, file, setProgress);
    if (result.ok) {
      setSent(true);
      setFile(null);
      setPhase("choose");
      router.refresh();
      return;
    }
    setPhase("failed");
    setFailure(t(`upload.${result.reason}`));
  };

  const cancel = async () => {
    setCanceling(true);
    setCancelFailed(false);
    let end: CancelEnd | undefined;
    try {
      ({ end } = await cancelPaymentAction(paymentId));
    } catch {
      end = undefined;
    }
    setCanceling(false);
    if (end === undefined) setCancelFailed(true);
    else onCanceled(end);
  };

  return (
    <div className="flex flex-col gap-5" data-testid="manual-payment">
      <div className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-4">
        <h3 className="m-0 font-display text-base font-bold">{label}</h3>
        <p className="m-0 text-sm text-muted">{t("intro")}</p>
        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-1">
            <label htmlFor={`${base}-amount`} className="text-[13px] font-medium text-muted">
              {t("amount")}
            </label>
            <CopyField
              id={`${base}-amount`}
              value={instructions.amountDisplay}
              copyLabel={t("copy")}
              copiedLabel={t("copied")}
              aria-describedby={undefined}
            />
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor={`${base}-reference`} className="text-[13px] font-medium text-muted">
              {t("reference")}
            </label>
            <CopyField
              id={`${base}-reference`}
              value={instructions.reference}
              copyLabel={t("copy")}
              copiedLabel={t("copied")}
              aria-describedby={undefined}
            />
            <span className="text-[13px] text-muted">{t("referenceHint")}</span>
          </div>
          {copyable.map((field) => (
            <div key={field.key} className="flex flex-col gap-1">
              <label
                htmlFor={`${base}-${field.key}`}
                className="text-[13px] font-medium text-muted"
              >
                {fieldName(field.key)}
              </label>
              <CopyField
                id={`${base}-${field.key}`}
                value={field.value}
                copyLabel={t("copy")}
                copiedLabel={t("copied")}
                aria-describedby={undefined}
              />
            </div>
          ))}
        </div>
        {note === null ? null : <p className="m-0 text-sm">{note}</p>}
      </div>

      {inReview ? (
        <InlineAlert tone="info">
          <div className="flex flex-col gap-1" data-testid="manual-in-review" role="status">
            <p className="m-0 inline-flex items-center gap-2 font-semibold">
              <Clock aria-hidden="true" className="size-4" />
              {t("review.title")}
            </p>
            <p className="m-0">
              {reviewHours > 0 ? t("review.within", { hours: reviewHours }) : t("review.body")}
            </p>
            {latest === null ? null : (
              <p className="m-0 inline-flex items-center gap-2 text-[13px] text-muted">
                <FileCheck2 aria-hidden="true" className="size-4" />
                {t("review.file", {
                  name: latest.fileName,
                  size: sizeText(latest.size),
                  date:
                    latest.createdAt === null
                      ? ""
                      : format.dateTime(new Date(latest.createdAt), { dateStyle: "medium" }),
                })}
              </p>
            )}
          </div>
        </InlineAlert>
      ) : (
        <div className="flex flex-col gap-3" data-testid="manual-upload">
          <h3 className="m-0 font-display text-base font-bold">{t("upload.title")}</h3>
          {rejected ? (
            <InlineAlert tone="warning">
              <p className="m-0" data-testid="manual-rejected">
                {t("review.rejected")}
                {latest.reviewNote === null ? "" : ` ${latest.reviewNote}`}
              </p>
            </InlineAlert>
          ) : null}
          <FileUpload
            prompt={t("upload.prompt")}
            rules={t("upload.rules", { size: sizeText(proofLimits.maxBytes) })}
            accept={proofAcceptOf(proofLimits)}
            maxBytes={proofLimits.maxBytes}
            multiple={false}
            items={
              file === null
                ? []
                : [
                    {
                      id: "proof",
                      name: file.name,
                      size: file.size,
                      ...(phase === "sending" ? { progress } : {}),
                      ...(phase === "failed" && failure !== null ? { error: failure } : {}),
                    },
                  ]
            }
            onFiles={choose}
            onRemove={() => {
              setFile(null);
              setPhase("choose");
              setFailure(null);
            }}
            removeLabel={(name) => t("upload.remove", { name })}
            tooBigText={() => t("problem.size")}
            wrongTypeText={() => t("problem.type")}
            formatSize={sizeText}
            disabled={phase === "sending"}
          />
          {file === null ? null : (
            <Preview
              key={`${file.name}-${String(file.size)}-${String(file.lastModified)}`}
              file={file}
            />
          )}
          {failure !== null && file === null ? (
            <p role="alert" className="m-0 text-[13px] font-medium text-danger">
              {failure}
            </p>
          ) : null}
          <Button
            variant="primary"
            size="lg"
            loading={phase === "sending"}
            disabled={file === null}
            onClick={() => void send()}
            data-testid="proof-send"
          >
            {phase === "failed" ? t("upload.retry") : t("upload.send")}
          </Button>
        </div>
      )}

      <div className="flex flex-col gap-2">
        <Button
          variant="ghost"
          size="sm"
          className="self-start"
          loading={canceling}
          onClick={() => void cancel()}
          data-testid="manual-cancel"
        >
          {t("cancel")}
        </Button>
        {cancelFailed ? (
          <p
            role="alert"
            className="m-0 text-[13px] font-medium text-danger"
            data-testid="manual-cancel-failed"
          >
            {t("cancelFailed")}
          </p>
        ) : null}
      </div>
    </div>
  );
}
