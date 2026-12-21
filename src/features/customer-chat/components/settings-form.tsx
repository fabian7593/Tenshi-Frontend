"use client";

import { useLocale, useTranslations } from "next-intl";
import { useState, useTransition, type SyntheticEvent } from "react";
import {
  Button,
  ChipsInput,
  Field,
  InfoTip,
  InlineAlert,
  Input,
  NumberField,
  Switch,
  Textarea,
} from "@/components/ui";
import { issuesOf, type ErrorView } from "@/lib/api-error";
import { useErrorText } from "@/lib/api-error/use-error-text";
import { saveChatAction } from "../actions/company";
import {
  bodyOf,
  colorOf,
  DEFAULT_COLOR,
  GREETING_MAX,
  MONTHLY_MAX,
  normalizeOrigin,
  type ChatSettings,
  type ChatView,
} from "../rules";
import { SourcesSection } from "./sources-section";

/**
 * The settings of the chat of the company in one form: on or off, what it says first, its color, what it may read,
 * where it opens and its own monthly limit. One action: "Save". The backend checks everything again.
 */
export function SettingsForm({
  view,
  settings,
  onChange,
  onSaved,
}: {
  view: ChatView;
  /** The settings being written (the preview draws them as they are typed). */
  settings: ChatSettings;
  onChange: (settings: ChatSettings) => void;
  onSaved: (view: ChatView) => void;
}) {
  const t = useTranslations("customerChat.settings");
  const locale = useLocale();
  const errors = useErrorText();
  const [pending, start] = useTransition();
  const [result, setResult] = useState<{ ok: true } | { view: ErrorView } | null>(null);
  const [websiteError, setWebsiteError] = useState<string | null>(null);
  const set = (change: Partial<ChatSettings>) => {
    setResult(null);
    onChange({ ...settings, ...change });
  };
  const failed = result !== null && "view" in result ? result.view : undefined;
  const fieldError = (field: string, label: string) => {
    const issue = issuesOf(failed, field)[0];
    return issue === undefined ? undefined : errors.issueText(issue, label);
  };
  const help = (name: string) => ({
    helpLabel: t("helpLabel", { name }),
    exampleLabel: t("example"),
  });
  const color = colorOf(settings.color);

  const addWebsites = (values: string[]) => {
    const added = values.filter((value) => !settings.origins.includes(value));
    const wrong = added.find((value) => normalizeOrigin(value) === null);
    if (wrong !== undefined) {
      setWebsiteError(t("websites.invalid", { value: wrong }));
      return;
    }
    setWebsiteError(null);
    const kept = values
      .map((value) => normalizeOrigin(value))
      .filter((value): value is string => value !== null);
    if (kept.length > view.limits.maxOrigins) {
      setWebsiteError(t("websites.tooMany", { max: view.limits.maxOrigins }));
      return;
    }
    set({ origins: [...new Set(kept)] });
  };

  const submit = (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    start(async () => {
      const answer = await saveChatAction(bodyOf(settings));
      if (answer.ok === true) {
        setResult({ ok: true });
        onSaved(answer.value);
      } else {
        setResult({ view: answer.view });
      }
    });
  };

  const notice =
    failed !== undefined && (failed.issues?.length ?? 0) === 0
      ? failed.reason === "not_in_plan"
        ? t("notInPlan")
        : errors.text(failed)
      : undefined;

  return (
    <form
      onSubmit={submit}
      className="flex min-w-0 flex-col gap-6"
      noValidate
      data-testid="chat-settings"
    >
      {notice === undefined ? null : <InlineAlert tone="danger">{notice}</InlineAlert>}
      {result !== null && "ok" in result ? (
        <InlineAlert tone="success">{t("saved")}</InlineAlert>
      ) : null}

      <div className="flex items-start justify-between gap-4 rounded-md border border-border p-4">
        <div className="flex min-w-0 flex-col gap-1">
          <span className="flex items-center gap-1.5 font-medium" id="chat-on-label">
            {t("enabled.label")}
            <InfoTip
              label={t("helpLabel", { name: t("enabled.label") })}
              help={t("enabled.help")}
            />
          </span>
          <span className="text-sm text-muted">{t("enabled.hint")}</span>
        </div>
        <Switch
          checked={settings.enabled}
          onCheckedChange={(enabled) => {
            set({ enabled });
          }}
          label={t("enabled.label")}
        />
      </div>

      <section className="flex flex-col gap-4" aria-labelledby="chat-look">
        <h3 id="chat-look" className="m-0 font-display text-base font-semibold">
          {t("look")}
        </h3>
        <Field
          label={t("greeting.label")}
          hint={t("greeting.hint")}
          help={t("greeting.help")}
          example={t("greeting.example")}
          {...help(t("greeting.label"))}
          error={fieldError("greeting", t("greeting.label"))}
        >
          {(control) => (
            <Textarea
              {...control}
              value={settings.greeting ?? ""}
              maxLength={GREETING_MAX}
              rows={2}
              onChange={(event) => {
                set({ greeting: event.target.value });
              }}
            />
          )}
        </Field>
        <Field
          label={t("color.label")}
          hint={t("color.hint")}
          help={t("color.help")}
          example="#0f766e"
          {...help(t("color.label"))}
          error={
            fieldError("color", t("color.label")) ??
            (settings.color !== null && settings.color !== "" && color === null
              ? t("color.invalid")
              : undefined)
          }
        >
          {(control) => (
            <div className="flex items-center gap-3">
              <input
                type="color"
                aria-label={t("color.picker")}
                value={color ?? DEFAULT_COLOR}
                onChange={(event) => {
                  set({ color: event.target.value });
                }}
                className="h-10 w-14 shrink-0 cursor-pointer rounded-md border border-border bg-surface p-1"
              />
              <Input
                {...control}
                value={settings.color ?? ""}
                placeholder={DEFAULT_COLOR}
                maxLength={7}
                autoComplete="off"
                spellCheck={false}
                onChange={(event) => {
                  set({ color: event.target.value });
                }}
              />
            </div>
          )}
        </Field>
      </section>

      <SourcesSection
        files={view.files}
        settings={settings}
        onChange={set}
        error={fieldError("source_ids", t("sources.title"))}
      />

      <section className="flex flex-col gap-4" aria-labelledby="chat-where">
        <h3 id="chat-where" className="m-0 font-display text-base font-semibold">
          {t("where")}
        </h3>
        <Field
          label={t("websites.label")}
          hint={t("websites.hint", { max: view.limits.maxOrigins })}
          help={t("websites.help")}
          example="https://www.example.com"
          {...help(t("websites.label"))}
          error={websiteError ?? fieldError("origins", t("websites.label"))}
        >
          {(control) => (
            <ChipsInput
              {...control}
              value={settings.origins}
              onChange={addWebsites}
              removeLabel={(item) => t("websites.remove", { website: item })}
              placeholder={t("websites.placeholder")}
              label={t("websites.label")}
            />
          )}
        </Field>
        <div className="flex items-start justify-between gap-4">
          <div className="flex min-w-0 flex-col gap-1">
            <span className="flex items-center gap-1.5 text-sm font-medium">
              {t("hosted.label")}
              <InfoTip
                label={t("helpLabel", { name: t("hosted.label") })}
                help={t("hosted.help")}
              />
            </span>
            <span className="text-sm text-muted">{t("hosted.hint")}</span>
          </div>
          <Switch
            checked={settings.hostedPage}
            onCheckedChange={(hostedPage) => {
              set({ hostedPage });
            }}
            label={t("hosted.label")}
          />
        </div>
      </section>

      <section className="flex flex-col gap-4" aria-labelledby="chat-month">
        <h3 id="chat-month" className="m-0 font-display text-base font-semibold">
          {t("month")}
        </h3>
        <Field
          label={t("limit.label")}
          hint={
            view.usage.planLimit === null
              ? t("limit.hint")
              : t("limit.hintPlan", { limit: view.usage.planLimit })
          }
          help={t("limit.help")}
          example="500"
          {...help(t("limit.label"))}
          error={fieldError("monthly_limit", t("limit.label"))}
        >
          {(control) => (
            <NumberField
              {...control}
              value={settings.monthlyLimit}
              onValueChange={(monthlyLimit) => {
                set({ monthlyLimit });
              }}
              locale={locale}
              maxFractionDigits={0}
              min={1}
              max={MONTHLY_MAX}
              placeholder={t("limit.placeholder")}
            />
          )}
        </Field>
      </section>

      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" variant="primary" disabled={pending} data-testid="chat-save">
          {pending ? t("saving") : t("save")}
        </Button>
        {settings.enabled && settings.origins.length === 0 && !settings.hostedPage ? (
          <span className="text-sm text-warning">{t("nowhere")}</span>
        ) : null}
      </div>
    </form>
  );
}
