"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import {
  Button,
  Card,
  CardContent,
  Checkbox,
  ConfirmDialog,
  Field,
  InfoTip,
  InlineAlert,
  RadioGroup,
  Stepper,
  toast,
} from "@/components/ui";
import { AnnouncementReview } from "./announcement-review";
import { AnnouncementTexts } from "./announcement-texts";
import { CompanyPicker } from "./company-picker";
import {
  previewAnnouncementAction,
  sendAnnouncementAction,
  type EmailActionError,
} from "../actions";
import type { AnnouncementPreview } from "../dal/email";
import {
  readAnnouncementDraft,
  type AnnouncementInput,
  type AnnouncementText,
  type AudienceKind,
} from "../schemas";

const STEPS = ["audience", "texts", "review"] as const;

/**
 * Write an announcement in three steps: who gets it, what it says (one text per language), and a check with how many
 * people get it and the email of each language before "Send", which asks once more with the number of people.
 */
export function AnnouncementComposer({
  kinds,
  plans,
  firstCompanies,
  languages,
  subscribed = null,
}: {
  kinds: readonly AudienceKind[];
  plans: readonly { code: string; name: string }[];
  firstCompanies: readonly { id: string; name: string }[];
  languages: readonly string[];
  /** How many people get the announcements today, before writing anything; null when it is not known. */
  subscribed?: number | null;
}) {
  const t = useTranslations("email.composer");
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [kind, setKind] = useState<AudienceKind>(kinds[0] ?? "everyone");
  const [planCodes, setPlanCodes] = useState<string[]>([]);
  const [companies, setCompanies] = useState<Map<string, string>>(new Map());
  const [texts, setTexts] = useState<Record<string, AnnouncementText>>(() =>
    Object.fromEntries(languages.map((language) => [language, { subject: "", body: "" }])),
  );
  const [problem, setProblem] = useState<EmailActionError | null>(null);
  const [preview, setPreview] = useState<AnnouncementPreview | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [pending, startTransition] = useTransition();

  const draft = (): AnnouncementInput => ({
    kind,
    ids: kind === "plans" ? planCodes : kind === "companies" ? [...companies.keys()] : [],
    texts,
  });
  const help = (name: string) => t("helpLabel", { name });

  const goToTexts = () => {
    if (kind !== "everyone" && draft().ids.length === 0) {
      setProblem("noAudience");
      return;
    }
    setProblem(null);
    setStep(1);
  };

  const goToReview = () => {
    const read = readAnnouncementDraft(draft(), languages);
    if (!read.ok) {
      setProblem(read.problem);
      return;
    }
    setProblem(null);
    setPreview(null);
    setStep(2);
    startTransition(async () => {
      const result = await previewAnnouncementAction(draft());
      if (result.ok) setPreview(result.value);
      else setProblem(result.error);
    });
  };

  const send = () => {
    startTransition(async () => {
      const result = await sendAnnouncementAction(draft());
      if (!result.ok) {
        setConfirming(false);
        setProblem(result.error);
        return;
      }
      toast({ tone: "success", title: t("sent", { count: result.recipients }) });
      router.push("/platform/email");
    });
  };

  const kindOptions = kinds.map((value) => ({
    value,
    label: t(`audience.${value}`),
    hint: t(`audience.${value}Hint`),
  }));

  return (
    <div className="flex flex-col gap-6" data-testid="announcement-composer">
      <Stepper
        label={t("stepsLabel")}
        current={step}
        steps={STEPS.map((id) => ({ id, label: t(`steps.${id}`) }))}
      />
      <Card>
        <CardContent className="flex flex-col gap-5 pt-6">
          {step === 0 ? (
            <>
              {subscribed === null ? null : (
                <p className="m-0 text-sm text-muted" data-testid="announcement-subscribed">
                  {t("subscribed", { count: subscribed })}
                </p>
              )}
              <Field
                label={t("audience.label")}
                help={t("audience.help")}
                helpLabel={help(t("audience.label"))}
              >
                {(control) => (
                  <RadioGroup
                    {...control}
                    label={t("audience.label")}
                    value={kind}
                    onValueChange={(value) => {
                      setKind(value as AudienceKind);
                      setProblem(null);
                    }}
                    options={kindOptions}
                  />
                )}
              </Field>
              {kind === "plans" ? (
                <fieldset className="flex flex-col gap-2">
                  <legend className="mb-2 flex items-center gap-1.5 text-sm font-semibold">
                    {t("audience.plansLabel")}
                    <InfoTip
                      label={help(t("audience.plansLabel"))}
                      help={t("audience.plansHelp")}
                    />
                  </legend>
                  {plans.length === 0 ? (
                    <p className="text-sm text-muted">{t("audience.noPlans")}</p>
                  ) : (
                    plans.map((plan) => (
                      <Checkbox
                        key={plan.code}
                        label={plan.name}
                        checked={planCodes.includes(plan.code)}
                        onChange={(event) => {
                          const on = event.target.checked;
                          setPlanCodes((all) =>
                            on ? [...all, plan.code] : all.filter((code) => code !== plan.code),
                          );
                          setProblem(null);
                        }}
                      />
                    ))
                  )}
                </fieldset>
              ) : null}
              {kind === "companies" ? (
                <CompanyPicker
                  firstCompanies={firstCompanies}
                  chosen={companies}
                  onChange={setCompanies}
                  onProblem={setProblem}
                />
              ) : null}
            </>
          ) : null}

          {step === 1 ? (
            <AnnouncementTexts
              languages={languages}
              texts={texts}
              setTexts={setTexts}
              onEdit={() => {
                setProblem(null);
              }}
            />
          ) : null}

          {step === 2 ? <AnnouncementReview preview={preview} problem={problem} /> : null}

          {problem === null ? null : (
            <InlineAlert tone="danger">{t(`problems.${problem}`)}</InlineAlert>
          )}

          <div className="flex flex-wrap justify-between gap-2">
            {step > 0 ? (
              <Button
                variant="ghost"
                disabled={pending && step === 2 && confirming}
                onClick={() => {
                  setProblem(null);
                  setStep(step - 1);
                }}
              >
                {t("back")}
              </Button>
            ) : (
              <span />
            )}
            {step === 0 ? (
              <Button variant="primary" onClick={goToTexts}>
                {t("next")}
              </Button>
            ) : step === 1 ? (
              <Button variant="primary" onClick={goToReview}>
                {t("next")}
              </Button>
            ) : (
              <Button
                variant="primary"
                disabled={preview === null || preview.recipients === 0}
                onClick={() => {
                  setConfirming(true);
                }}
              >
                {t("send")}
              </Button>
            )}
          </div>
        </CardContent>
      </Card>
      {preview === null ? null : (
        <ConfirmDialog
          open={confirming}
          onOpenChange={setConfirming}
          title={t("confirm.title")}
          description={t("confirm.body", { count: preview.recipients })}
          confirmLabel={t("confirm.action", { count: preview.recipients })}
          cancelLabel={t("confirm.cancel")}
          confirmVariant="primary"
          pending={pending}
          onConfirm={send}
        />
      )}
    </div>
  );
}
