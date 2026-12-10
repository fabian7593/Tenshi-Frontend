"use client";

import { useFormatter, useTranslations } from "next-intl";
import { useActionState, useState } from "react";
import { Button, Checkbox, Field, InlineAlert, Input, submitKeeping } from "@/components/ui";
import { useErrorText } from "@/lib/api-error/use-error-text";
import { BRAND_BACKGROUNDS, checkAccent, normalizeAccent } from "@/lib/design/brand";
import type { BrandState, BrandingView } from "../schemas";
import { BrandPreview, type BrandPreviewLabels } from "./brand-preview";
import { ColorChecks } from "./color-checks";
import { LogoField } from "./logo-field";

const NAME_MAX = 150;

/**
 * The brand of the company in one form: the logo, the display name, the color (with the preview of both themes and the
 * contrast in words), and, with white label, the sign-in address and "powered by". The plan decides what is offered;
 * the backend decides again on every save, and its `low_contrast` and `slug_*` answers show on their own field.
 */
export function BrandForm({
  view,
  companyName,
  appName,
  canEdit,
  action,
  removeLogo,
}: {
  view: BrandingView;
  companyName: string;
  appName: string;
  canEdit: boolean;
  action: (previous: BrandState, data: FormData) => Promise<BrandState>;
  removeLogo: () => Promise<BrandState>;
}) {
  const t = useTranslations("branding");
  const format = useFormatter();
  const errors = useErrorText();
  const [state, formAction, pending] = useActionState<BrandState, FormData>(action, {});
  const [name, setName] = useState(view.displayName);
  const [accent, setAccent] = useState(view.accent ?? "");
  const [slug, setSlug] = useState(view.slug ?? "");
  const [hide, setHide] = useState(view.hidePoweredBy);
  const whiteLabel = view.level === "white_label";
  const editable = canEdit && view.level !== "none";
  const valid = accent.trim() === "" ? null : normalizeAccent(accent);
  const typed = accent.trim() !== "";
  const shownName = name.trim() === "" ? companyName : name.trim();
  const issue = (field: string) => state.view?.issues?.find((item) => item.field === field);
  // These answers belong to one field, and their own text (with the date or the advice) says more than "not valid"
  const reasonField = (): string | undefined => {
    switch (state.view?.reason) {
      case "low_contrast":
        return "accent_color";
      case "slug_taken":
      case "slug_retired":
        return "slug";
      default:
        return undefined;
    }
  };
  const fieldText = (field: string, label?: string) => {
    if (state.view !== undefined && reasonField() === field) return errors.text(state.view);
    const found = issue(field);
    return found === undefined ? undefined : errors.issueText(found, label);
  };
  const notice =
    state.view !== undefined &&
    (state.view.issues?.length ?? 0) === 0 &&
    reasonField() === undefined
      ? errors.text(state.view)
      : undefined;
  const lowContrast = state.view?.reason === "low_contrast" || issue("accent_color") !== undefined;
  const previewLabels = (theme: string): BrandPreviewLabels => ({
    group: t("preview.label", { theme }),
    menuItem: t("preview.menuItem"),
    menuOther: t("preview.menuOther"),
    heading: t("preview.heading"),
    button: t("preview.button"),
    link: t("preview.link"),
    powered: t("preview.powered", { brand: appName }),
  });
  const logo = view.logo === null || view.logo.src === "" ? null : view.logo.src;
  const min = view.limits.slugMin;
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <form
        onSubmit={submitKeeping(formAction)}
        className="flex min-w-0 flex-col gap-6"
        noValidate
        data-testid="brand-form"
      >
        {notice === undefined ? null : <InlineAlert tone="danger">{notice}</InlineAlert>}
        {state.ok === true ? <InlineAlert tone="success">{t("saved")}</InlineAlert> : null}
        <section className="flex flex-col gap-3" aria-labelledby="brand-logo">
          <h2 id="brand-logo" className="m-0 font-display text-lg font-semibold">
            {t("logo.title")}
          </h2>
          <LogoField view={view} name={shownName} canEdit={editable} remove={removeLogo} />
        </section>
        <section className="flex flex-col gap-4" aria-labelledby="brand-color">
          <h2 id="brand-color" className="m-0 font-display text-lg font-semibold">
            {t("color.title")}
          </h2>
          <Field
            label={t("name.label")}
            hint={t("name.hint", { name: companyName })}
            error={fieldText("display_name")}
          >
            {(control) => (
              <Input
                {...control}
                name="display_name"
                value={name}
                maxLength={NAME_MAX + 50}
                readOnly={!editable}
                onChange={(event) => {
                  setName(event.target.value);
                }}
              />
            )}
          </Field>
          <Field
            label={t("color.label")}
            hint={t("color.hint")}
            error={
              fieldText("accent_color") ??
              (typed && valid === null ? t("color.invalid") : undefined)
            }
          >
            {(control) => (
              <div className="flex items-center gap-3">
                <input
                  type="color"
                  aria-label={t("color.picker")}
                  value={valid ?? BRAND_BACKGROUNDS.dark}
                  disabled={!editable}
                  onChange={(event) => {
                    setAccent(event.target.value);
                  }}
                  className="h-10 w-14 shrink-0 cursor-pointer rounded-md border border-border bg-surface p-1 disabled:cursor-not-allowed disabled:opacity-50"
                />
                <Input
                  {...control}
                  name="accent_color"
                  value={accent}
                  placeholder="#1a73e8"
                  maxLength={9}
                  readOnly={!editable}
                  autoComplete="off"
                  spellCheck={false}
                  onChange={(event) => {
                    setAccent(event.target.value);
                  }}
                />
                {editable && typed ? (
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => {
                      setAccent("");
                    }}
                  >
                    {t("color.reset")}
                  </Button>
                ) : null}
              </div>
            )}
          </Field>
          {valid === null ? null : (
            <ColorChecks
              check={checkAccent(valid)}
              refused={lowContrast ? state.view?.details : undefined}
              labels={{
                title: t("color.checksTitle"),
                light: t("color.light"),
                dark: t("color.dark"),
                text: t("color.text"),
                ok: t("color.ok"),
                fails: t("color.fails"),
                tooLight: t("color.tooLight"),
                tooDark: t("color.tooDark"),
                ratio: (name, ratio, required) =>
                  t("color.ratio", {
                    name,
                    ratio: format.number(ratio, { maximumFractionDigits: 2 }),
                    min: format.number(required),
                  }),
                rule: t("color.rule"),
              }}
            />
          )}
        </section>
        {whiteLabel ? (
          <section className="flex flex-col gap-4" aria-labelledby="brand-address">
            <h2 id="brand-address" className="m-0 font-display text-lg font-semibold">
              {t("address.title")}
            </h2>
            <Field
              label={t("address.label")}
              hint={t("address.hint", {
                example: `/o/${slug === "" ? "acme" : slug}/sign-in`,
                min,
                max: view.limits.slugMax,
              })}
              error={fieldText("slug")}
            >
              {(control) => (
                <Input
                  {...control}
                  name="slug"
                  value={slug}
                  maxLength={view.limits.slugMax + 20}
                  readOnly={!editable}
                  autoComplete="off"
                  spellCheck={false}
                  onChange={(event) => {
                    setSlug(event.target.value.toLowerCase());
                  }}
                />
              )}
            </Field>
            {view.slug !== null && slug !== view.slug ? (
              <InlineAlert tone="warning">{t("address.warning")}</InlineAlert>
            ) : null}
            <p className="m-0 text-[13px] text-muted">
              {t("address.wait", { days: view.limits.slugWaitDays })}
            </p>
            <Checkbox
              name="hide_powered_by"
              label={t("powered.label")}
              hint={t("powered.hint")}
              checked={hide}
              disabled={!editable}
              onChange={(event) => {
                setHide(event.target.checked);
              }}
            />
          </section>
        ) : null}
        {editable ? (
          <Button type="submit" variant="primary" loading={pending} className="self-start">
            {t("save")}
          </Button>
        ) : null}
      </form>
      <section className="flex min-w-0 flex-col gap-3" aria-labelledby="brand-preview">
        <h2 id="brand-preview" className="m-0 font-display text-lg font-semibold">
          {t("preview.title")}
        </h2>
        <div className="flex flex-col gap-3 sm:flex-row lg:flex-col xl:flex-row">
          {(["light", "dark"] as const).map((theme) => (
            <BrandPreview
              key={theme}
              theme={theme}
              name={shownName}
              logo={logo}
              accent={valid}
              hidePoweredBy={whiteLabel && hide}
              labels={previewLabels(t(`preview.${theme}`))}
            />
          ))}
        </div>
      </section>
    </div>
  );
}
