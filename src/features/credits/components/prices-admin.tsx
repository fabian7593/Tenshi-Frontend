"use client";

import { useFormatter, useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import {
  Badge,
  Button,
  Dialog,
  EmptyState,
  Field,
  Folded,
  InfoTip,
  Input,
  Switch,
  Textarea,
  TranslationsField,
} from "@/components/ui";
import {
  translationsDraft,
  translationsPatch,
  type TranslationsDraft,
} from "@/lib/i18n/translations";
import { saveActionPriceAction } from "../actions/platform";
import { CREDIT_PERMISSIONS as P } from "../state";
import {
  ACTION_DESCRIPTION_MAX,
  ACTION_NAME_MAX,
  isFreeAction,
  parseCredits,
  type ActionPriceAdminView,
} from "../rules";
import { useCreditsAction } from "./use-credits-action";
import { useFieldHelp } from "./use-field-help";
import { useFirstField } from "./use-first-field";

function PriceDialog({
  price,
  languages,
  onClose,
}: {
  price: ActionPriceAdminView;
  languages: readonly string[];
  onClose: () => void;
}) {
  const t = useTranslations("credits.platform.prices.form");
  const help = useFieldHelp("price");
  const charges = help("isActive", t("isActive"));
  const first = useFirstField();
  const [texts, setTexts] = useState<TranslationsDraft>(
    translationsDraft(price.translations, languages),
  );
  const { run, pending, failure } = useCreditsAction();
  const [name, setName] = useState(price.name);
  const [description, setDescription] = useState(price.description ?? "");
  const [credits, setCredits] = useState(String(price.credits));
  const [isActive, setIsActive] = useState(price.isActive);
  const amount = parseCredits(credits);
  const nameMissing = name.trim() === "";
  return (
    <Dialog
      open
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      title={t("title")}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t("cancel")}
          </Button>
          <Button
            variant="primary"
            loading={pending}
            disabled={amount === null || nameMissing}
            data-testid="price-save"
            onClick={() => {
              if (amount === null) return;
              run(
                () =>
                  saveActionPriceAction(
                    price.id,
                    { name, description, credits: amount, isActive },
                    translationsPatch(price.translations, texts) ?? null,
                  ),
                t("saved"),
                onClose,
              );
            }}
          >
            {t("save")}
          </Button>
        </>
      }
    >
      {/* The price is what people come to change: it goes first */}
      <Field
        label={t("credits")}
        {...help("credits", t("credits"))}
        hint={t("creditsHint")}
        error={amount === null ? t("invalidCredits") : undefined}
      >
        {(control) => (
          <Input
            {...control}
            ref={first}
            inputMode="numeric"
            value={credits}
            onChange={(event) => {
              setCredits(event.target.value);
            }}
          />
        )}
      </Field>
      <div className="flex items-start justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className="flex items-center gap-1.5">
            <span className="text-sm font-semibold">{t("isActive")}</span>
            <InfoTip label={charges.helpLabel} help={charges.help} />
          </span>
          <span className="text-[13px] text-muted">{t("isActiveHint")}</span>
        </div>
        <Switch label={t("isActive")} checked={isActive} onCheckedChange={setIsActive} />
      </div>
      <Field
        label={t("name")}
        {...help("name", t("name"))}
        hint={t("nameHint")}
        error={nameMissing ? t("invalidName") : undefined}
      >
        {(control) => (
          <Input
            {...control}
            value={name}
            maxLength={ACTION_NAME_MAX}
            onChange={(event) => {
              setName(event.target.value);
            }}
          />
        )}
      </Field>
      <Field label={t("description")} {...help("description", t("description"))}>
        {(control) => (
          <Textarea
            {...control}
            rows={2}
            value={description}
            maxLength={ACTION_DESCRIPTION_MAX}
            onChange={(event) => {
              setDescription(event.target.value);
            }}
          />
        )}
      </Field>
      <TranslationsField
        languages={languages}
        value={texts}
        onChange={setTexts}
        original={{ name, description }}
      />
      {/* The name the code of the app gives the action: for whoever writes that code, folded */}
      <Folded title={t("technical")}>
        <span className="text-xs text-muted">
          {t("code")} <code className="[overflow-wrap:anywhere]">{price.code}</code>
        </span>
      </Folded>
      {failure === undefined ? null : (
        <p role="alert" className="m-0 text-[13px] font-medium text-danger">
          {failure}
        </p>
      )}
    </Dialog>
  );
}

/**
 * The prices of the actions (`credit_action_price.*`): the actions are declared by the code of the app, so there is nothing
 * to create or delete here, and the (i) on top says it. An action that is off, or costs 0, is free.
 */
export function PricesAdmin({
  prices,
  languages,
  permissions,
}: {
  prices: readonly ActionPriceAdminView[];
  /** The active languages of the platform: the texts of an action can be written in each one. */
  languages: readonly string[];
  permissions: readonly string[];
}) {
  const t = useTranslations("credits.platform.prices");
  const format = useFormatter();
  // The code of the app names its actions in English: who looks reads them in their language, and edits the original
  const locale = useLocale();
  const [editing, setEditing] = useState<ActionPriceAdminView | null>(null);
  const canEdit = permissions.includes(P.priceUpdate);
  return (
    <div className="mt-6 flex flex-col gap-4">
      <p
        className="m-0 flex items-center gap-1.5 text-[13px] text-muted"
        data-testid="prices-where"
      >
        <span>{t("where")}</span>
        <InfoTip label={t("tipLabel")} help={t("tip")} />
      </p>
      {prices.length === 0 ? (
        <EmptyState title={t("empty")} />
      ) : (
        <div className="relative overflow-x-auto rounded-lg border border-border">
          <table className="w-full border-collapse text-sm" data-testid="prices-table">
            <thead>
              <tr className="border-b border-border bg-surface text-left text-[13px] text-muted">
                <th scope="col" className="px-3 py-2 font-medium">
                  {t("action")}
                </th>
                <th scope="col" className="px-3 py-2 text-right font-medium">
                  {t("credits")}
                </th>
                <th scope="col" className="px-3 py-2 font-medium">
                  {t("state")}
                </th>
                {canEdit ? (
                  <th scope="col" className="px-3 py-2">
                    <span className="sr-only">{t("actionsColumn")}</span>
                  </th>
                ) : null}
              </tr>
            </thead>
            <tbody>
              {prices.map((price) => (
                <tr
                  key={price.id}
                  className="border-b border-border last:border-b-0"
                  data-testid={`price-row-${price.code}`}
                >
                  <td className="px-3 py-2">
                    <span className="block font-semibold [overflow-wrap:anywhere]">
                      {price.translations[locale]?.name || price.name}
                    </span>
                    {price.declared ? null : (
                      <span className="block text-xs text-muted">{t("undeclared")}</span>
                    )}
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums">
                    {format.number(price.credits)}
                  </td>
                  <td className="px-3 py-2">
                    {isFreeAction(price) ? (
                      <Badge tone="neutral">{t("free")}</Badge>
                    ) : (
                      <Badge tone="success">{t("charges")}</Badge>
                    )}
                  </td>
                  {canEdit ? (
                    <td className="px-3 py-2 text-right">
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          setEditing(price);
                        }}
                      >
                        {t("edit")}
                      </Button>
                    </td>
                  ) : null}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {editing === null ? null : (
        <PriceDialog
          key={editing.id}
          price={editing}
          languages={languages}
          onClose={() => {
            setEditing(null);
          }}
        />
      )}
    </div>
  );
}
