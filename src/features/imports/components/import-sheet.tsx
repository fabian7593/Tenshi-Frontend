"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Button, InlineAlert, Sheet, Stepper } from "@/components/ui";
import type { ErrorView } from "@/lib/api-error";
import { useErrorText } from "@/lib/api-error/use-error-text";
import { cancelUpload, startUpload, useTray } from "@/features/uploads";
import { importProgressAction, previewImportAction, startImportAction } from "../actions/imports";
import type { ImportProgress, PreviewView } from "../dal/imports";
import { canImport, choiceOf, isFinished, missingFields, STEPS, type ColumnChoice } from "../rules";
import { StepMatch, type ImporterField } from "./step-match";
import { StepPreview } from "./step-preview";
import { StepResult } from "./step-result";
import { StepUpload } from "./step-upload";

const POLL_MS = 1500;

/** The four steps of an import of [importer]: upload the CSV, match the columns, see the errors, import. */
export function ImportSheet({
  importer,
  open,
  onOpenChange,
}: {
  importer: {
    name: string;
    label: string;
    delimiter: string | null;
    fields: readonly ImporterField[];
  };
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const t = useTranslations("imports");
  const errors = useErrorText();
  const router = useRouter();
  const tray = useTray();
  const [step, setStep] = useState(0);
  const [uploadKey, setUploadKey] = useState<string | null>(null);
  const [headers, setHeaders] = useState<readonly string[]>([]);
  const [choice, setChoice] = useState<ColumnChoice>({});
  const [preview, setPreview] = useState<PreviewView | null>(null);
  const [progress, setProgress] = useState<ImportProgress | null>(null);
  const [failure, setFailure] = useState<ErrorView | null>(null);
  const [busy, setBusy] = useState(false);
  const asked = useRef<string | null>(null);
  const item = uploadKey === null ? null : (tray.find((entry) => entry.key === uploadKey) ?? null);
  const uploadId = item?.state === "done" ? item.tusId : null;
  const body = (columns: ColumnChoice) => ({
    importer: importer.name,
    upload_id: uploadId ?? "",
    columns,
  });

  const reset = () => {
    setStep(0);
    setUploadKey(null);
    setHeaders([]);
    setChoice({});
    setPreview(null);
    setProgress(null);
    setFailure(null);
    asked.current = null;
  };

  // The file is up: its columns, matched by their names (nothing is saved)
  useEffect(() => {
    if (uploadId === null || asked.current === uploadId) return;
    asked.current = uploadId;
    void previewImportAction({ importer: importer.name, upload_id: uploadId, columns: {} }).then(
      (answer) => {
        if (answer.ok !== true) {
          setFailure(answer.view);
          return;
        }
        setHeaders(answer.value.headers);
        setChoice(choiceOf(answer.value.columns));
        setStep(1);
      },
    );
  }, [uploadId, importer.name]);

  // The import runs in the background: asked again until it ends
  useEffect(() => {
    if (progress === null || isFinished(progress.status)) return;
    const timer = setTimeout(() => {
      void importProgressAction(progress.id).then((answer) => {
        if (answer.ok === true) setProgress(answer.value);
      });
    }, POLL_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [progress]);

  const check = async () => {
    setBusy(true);
    setFailure(null);
    const answer = await previewImportAction(body(choice));
    setBusy(false);
    if (answer.ok !== true) setFailure(answer.view);
    else {
      setPreview(answer.value);
      setStep(2);
    }
  };

  const run = async () => {
    setBusy(true);
    setFailure(null);
    const answer = await startImportAction(body(choice));
    setBusy(false);
    if (answer.ok !== true) setFailure(answer.view);
    else {
      setProgress(answer.value);
      setStep(3);
    }
  };

  const close = (next: boolean) => {
    onOpenChange(next);
    if (!next) {
      if (progress !== null) router.refresh();
      reset();
    }
  };

  const columns = importer.fields.map((field) => ({
    ...field,
    header: choice[field.field] || null,
  }));
  const steps = STEPS.map((id) => ({ id, label: t(`steps.${id}`) }));
  return (
    <Sheet
      open={open}
      onOpenChange={close}
      title={t("title", { what: importer.label })}
      description={t("description")}
    >
      <div className="flex flex-col gap-5">
        <Stepper steps={steps} current={step} label={t("stepsLabel")} />
        {step === 0 ? (
          <StepUpload
            importer={importer}
            item={item}
            onFile={(file) => {
              setFailure(null);
              setUploadKey(startUpload(file));
            }}
            onRemove={() => {
              if (uploadKey !== null) void cancelUpload(uploadKey);
              reset();
            }}
          />
        ) : null}
        {step === 1 ? (
          <StepMatch
            fields={importer.fields}
            headers={headers}
            choice={choice}
            onChange={setChoice}
          />
        ) : null}
        {step === 2 && preview !== null ? <StepPreview preview={preview} /> : null}
        {step === 3 && progress !== null ? <StepResult progress={progress} /> : null}
        {failure === null ? null : <InlineAlert tone="danger">{errors.text(failure)}</InlineAlert>}
        <div className="flex flex-wrap justify-end gap-2">
          {step === 1 || step === 2 ? (
            <Button
              variant="ghost"
              onClick={() => {
                setStep(step - 1);
              }}
              disabled={busy}
            >
              {t("back")}
            </Button>
          ) : null}
          {step === 0 && uploadId !== null && headers.length > 0 ? (
            <Button
              variant="primary"
              onClick={() => {
                setStep(1);
              }}
            >
              {t("next")}
            </Button>
          ) : null}
          {step === 1 ? (
            <Button
              variant="primary"
              loading={busy}
              disabled={missingFields(columns, choice).length > 0}
              onClick={() => void check()}
            >
              {t("check")}
            </Button>
          ) : null}
          {step === 2 && preview !== null ? (
            <Button
              variant="primary"
              loading={busy}
              disabled={!canImport(preview)}
              onClick={() => void run()}
            >
              {t("start", { count: preview.good_rows })}
            </Button>
          ) : null}
          {step === 3 && progress !== null && isFinished(progress.status) ? (
            <Button
              variant="primary"
              onClick={() => {
                close(false);
              }}
            >
              {t("finish")}
            </Button>
          ) : null}
        </div>
      </div>
    </Sheet>
  );
}
