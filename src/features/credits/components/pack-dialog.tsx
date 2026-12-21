"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import {
  Button,
  CurrencySelect,
  Dialog,
  Field,
  InfoTip,
  Input,
  Switch,
  TranslationsField,
} from "@/components/ui";
import {
  translationsDraft,
  translationsPatch,
  type TranslationsDraft,
} from "@/lib/i18n/translations";
import { savePackAction } from "../actions/platform";
import type { PackAdminView } from "../rules";
import { useCreditsAction } from "./use-credits-action";
import { useFieldHelp } from "./use-field-help";
import { useFirstField } from "./use-first-field";

export type PackRow = PackAdminView & { priceText: string };

interface Draft {
  name: string;
  credits: string;
  price: string;
  currency: string;
  isActive: boolean;
  sortOrder: string;
}

const blank: Draft = {
  name: "",
  credits: "",
  price: "",
  currency: "USD",
  isActive: true,
  sortOrder: "0",
};
const draftOf = (pack: PackRow): Draft => ({
  name: pack.name,
  credits: String(pack.credits),
  price: pack.priceText,
  currency: pack.currency,
  isActive: pack.isActive,
  sortOrder: String(pack.sortOrder),
});

/**
 * Makes a pack or edits one. The credits, the price and the currency of a pack that exists never change (somebody may have
 * bought it); its name, its translations, its order and whether it is on sale do.
 */
export function PackDialog({
  pack,
  languages,
  open,
  onOpenChange,
}: {
  pack: PackRow | null;
  languages: readonly string[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const t = useTranslations("credits.platform.packs.form");
  const help = useFieldHelp("pack");
  const onSale = help("isActive", t("isActive"));
  const first = useFirstField();
  const { run, pending, failure, clear } = useCreditsAction();
  const [draft, setDraft] = useState<Draft>(pack === null ? blank : draftOf(pack));
  const saved = pack?.translations ?? {};
  const [texts, setTexts] = useState<TranslationsDraft>(translationsDraft(saved, languages));
  const editing = pack !== null;
  const set = (patch: Partial<Draft>) => {
    setDraft((current) => ({ ...current, ...patch }));
  };
  const submit = () => {
    run(
      () =>
        savePackAction(
          pack?.id ?? null,
          {
            name: draft.name,
            credits: Number(draft.credits) || 0,
            price: editing ? "1" : draft.price,
            currency: draft.currency,
            isActive: draft.isActive,
            sortOrder: Number(draft.sortOrder) || 0,
          },
          translationsPatch(saved, texts) ?? null,
        ),
      t("saved"),
      () => {
        onOpenChange(false);
      },
    );
  };
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        onOpenChange(next);
        if (!next) clear();
      }}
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
          <Button variant="primary" loading={pending} onClick={submit} data-testid="pack-save">
            {t("save")}
          </Button>
        </>
      }
    >
      <Field label={t("name")} {...help("name", t("name"))}>
        {(control) => (
          <Input
            {...control}
            ref={first}
            value={draft.name}
            maxLength={150}
            onChange={(event) => {
              set({ name: event.target.value });
            }}
          />
        )}
      </Field>
      {editing ? null : (
        <>
          <Field label={t("credits")} {...help("credits", t("credits"))}>
            {(control) => (
              <Input
                {...control}
                inputMode="numeric"
                value={draft.credits}
                onChange={(event) => {
                  set({ credits: event.target.value });
                }}
              />
            )}
          </Field>
          <Field label={t("price")} {...help("price", t("price"))} hint={t("priceHint")}>
            {(control) => (
              <Input
                {...control}
                inputMode="decimal"
                value={draft.price}
                onChange={(event) => {
                  set({ price: event.target.value });
                }}
              />
            )}
          </Field>
          <Field
            label={t("currency")}
            {...help("currency", t("currency"))}
            hint={t("currencyHint")}
          >
            {(control) => (
              <CurrencySelect
                {...control}
                label={t("currency")}
                value={draft.currency}
                first={["USD"]}
                searchPlaceholder={t("currencySearch")}
                emptyText={t("currencyNone")}
                onValueChange={(value) => {
                  set({ currency: value });
                }}
              />
            )}
          </Field>
        </>
      )}
      <Field
        label={t("sortOrder")}
        {...help("sortOrder", t("sortOrder"))}
        hint={t("sortOrderHint")}
      >
        {(control) => (
          <Input
            {...control}
            inputMode="numeric"
            value={draft.sortOrder}
            onChange={(event) => {
              set({ sortOrder: event.target.value });
            }}
          />
        )}
      </Field>
      <div className="flex items-center justify-between gap-4">
        <span className="flex items-center gap-1.5">
          <span className="text-sm font-semibold">{t("isActive")}</span>
          <InfoTip label={onSale.helpLabel} help={onSale.help} />
        </span>
        <Switch
          checked={draft.isActive}
          onCheckedChange={(isActive) => {
            set({ isActive });
          }}
          label={t("isActive")}
        />
      </div>
      {/* A pack has no description: only its name can be translated */}
      <TranslationsField
        languages={languages}
        value={texts}
        onChange={setTexts}
        original={{ name: draft.name, description: "" }}
        fields={["name"]}
      />
      {failure === undefined ? null : (
        <p role="alert" className="m-0 text-[13px] font-medium text-danger">
          {failure}
        </p>
      )}
    </Dialog>
  );
}
