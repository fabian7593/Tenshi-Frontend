"use client";

import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { Button, Combobox, Dialog, Field, Input, type SelectOption } from "@/components/ui";
import { saveRateAction } from "../actions/platform";
import { ANY_RATE, modelsOfRate, OTHER_MODEL, type RateOption } from "../rate-rules";
import type { RateView } from "../rules";
import { useCreditsAction } from "./use-credits-action";
import { useFieldHelp } from "./use-field-help";
import { useFirstField } from "./use-first-field";
import { useProviderName } from "./use-provider-name";

interface Draft {
  provider: string;
  model: string;
  /** The name of a model the lists do not have yet (when "Another model" is chosen) */
  other: string;
  input: string;
  output: string;
  cached: string;
}

const blank: Draft = {
  provider: ANY_RATE,
  model: ANY_RATE,
  other: "",
  input: "",
  output: "",
  cached: "",
};
const draftOf = (rate: RateView): Draft => ({
  provider: rate.provider,
  model: rate.model,
  other: "",
  input: String(rate.inputPerMillion),
  output: String(rate.outputPerMillion),
  cached: rate.cachedInputPerMillion === null ? "" : String(rate.cachedInputPerMillion),
});

/**
 * A new rate or a change of one. The provider and the model are chosen from lists (the ones Tenshi knows and the ones the
 * AI settings of the app use), with "every provider" and "every model" said in words; only a model the lists do not have
 * yet is written, after choosing "Another model". The provider and the model of a rate that exists never change.
 */
export function RateDialog({
  rate,
  options,
  onOpenChange,
}: {
  rate: RateView | null;
  options: readonly RateOption[];
  onOpenChange: (open: boolean) => void;
}) {
  const t = useTranslations("credits.platform.rates.form");
  const providerName = useProviderName();
  const { run, pending, failure } = useCreditsAction();
  const [draft, setDraft] = useState<Draft>(rate === null ? blank : draftOf(rate));
  const editing = rate !== null;
  const help = useFieldHelp("rate");
  // The first field takes the focus, not its (i): the provider of a new rate, the input of one that exists
  const providerBox = useRef<HTMLDivElement>(null);
  const first = useFirstField(() =>
    editing ? null : (providerBox.current?.querySelector<HTMLElement>('[role="combobox"]') ?? null),
  );
  const set = (patch: Partial<Draft>) => {
    setDraft((current) => ({ ...current, ...patch }));
  };
  const providers: SelectOption[] = [
    { value: ANY_RATE, label: t("anyProvider") },
    ...options.map((option) => ({
      value: option.provider,
      label: option.configured
        ? t("inUse", { name: providerName(option.provider) })
        : providerName(option.provider),
    })),
  ];
  const models: SelectOption[] = [
    {
      value: ANY_RATE,
      label:
        draft.provider === ANY_RATE
          ? t("anyModel")
          : t("anyModelOf", { provider: providerName(draft.provider) }),
    },
    ...modelsOfRate(options, draft.provider).map((model) => ({
      value: model.model,
      label: model.configured ? t("inUse", { name: model.model }) : model.model,
    })),
    { value: OTHER_MODEL, label: t("otherModel") },
  ];
  const model = draft.model === OTHER_MODEL ? draft.other.trim() : draft.model;
  const number = (key: "input" | "output" | "cached", label: string, hint?: string) => (
    <Field label={label} {...help(key, label)} hint={hint}>
      {(control) => (
        <Input
          {...control}
          ref={editing && key === "input" ? first : undefined}
          value={draft[key]}
          inputMode="numeric"
          onChange={(event) => {
            set({ [key]: event.target.value });
          }}
        />
      )}
    </Field>
  );
  return (
    <Dialog
      open
      onOpenChange={onOpenChange}
      title={editing ? t("editTitle") : t("createTitle")}
      description={editing ? t("fixed") : undefined}
      footer={
        <>
          <Button
            variant="secondary"
            onClick={() => {
              onOpenChange(false);
            }}
          >
            {t("cancel")}
          </Button>
          <Button
            variant="primary"
            loading={pending}
            data-testid="rate-save"
            onClick={() => {
              run(
                () =>
                  saveRateAction(rate?.id ?? null, {
                    provider: draft.provider,
                    model,
                    inputPerMillion: Number(draft.input) || 0,
                    outputPerMillion: Number(draft.output) || 0,
                    cachedInputPerMillion:
                      draft.cached.trim() === "" ? null : Number(draft.cached) || 0,
                  }),
                t("saved"),
                () => {
                  onOpenChange(false);
                },
              );
            }}
          >
            {t("save")}
          </Button>
        </>
      }
    >
      {editing ? (
        <>
          <Field label={t("provider")} {...help("provider", t("provider"))}>
            {(control) => (
              <Input
                {...control}
                value={
                  draft.provider === ANY_RATE ? t("anyProvider") : providerName(draft.provider)
                }
                disabled
              />
            )}
          </Field>
          <Field label={t("model")} {...help("model", t("model"))}>
            {(control) => (
              <Input
                {...control}
                value={draft.model === ANY_RATE ? t("anyModel") : draft.model}
                disabled
              />
            )}
          </Field>
        </>
      ) : (
        <>
          <div ref={providerBox}>
            <Field
              label={t("provider")}
              {...help("provider", t("provider"))}
              hint={t("providerHint")}
            >
              {(control) => (
                <Combobox
                  {...control}
                  label={t("provider")}
                  value={draft.provider}
                  options={providers}
                  searchPlaceholder={t("search")}
                  emptyText={t("nothing")}
                  onValueChange={(value) => {
                    // The models are the ones of the provider: a model of another one is not kept
                    set({ provider: value, model: ANY_RATE, other: "" });
                  }}
                />
              )}
            </Field>
          </div>
          <Field label={t("model")} {...help("model", t("model"))} hint={t("modelHint")}>
            {(control) => (
              <Combobox
                {...control}
                label={t("model")}
                value={draft.model}
                options={models}
                searchPlaceholder={t("search")}
                emptyText={t("nothing")}
                onValueChange={(value) => {
                  set({ model: value });
                }}
              />
            )}
          </Field>
          {draft.model === OTHER_MODEL ? (
            <Field label={t("otherName")} {...help("other", t("otherName"))} hint={t("otherHint")}>
              {(control) => (
                <Input
                  {...control}
                  value={draft.other}
                  maxLength={150}
                  autoComplete="off"
                  spellCheck={false}
                  onChange={(event) => {
                    set({ other: event.target.value });
                  }}
                />
              )}
            </Field>
          ) : null}
        </>
      )}
      {number("input", t("input"))}
      {number("output", t("output"))}
      {number("cached", t("cached"), t("cachedHint"))}
      {failure === undefined ? null : (
        <p role="alert" className="m-0 text-[13px] font-medium text-danger">
          {failure}
        </p>
      )}
    </Dialog>
  );
}
