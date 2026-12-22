"use client";

import Link from "@/components/ui/link";
import { useLocale, useTimeZone, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button, Checkbox, DatePicker, Field, InlineAlert, Input, toast } from "@/components/ui";
import type { ApiIssue } from "@/lib/api-error";
import { useErrorText } from "@/lib/api-error/use-error-text";
import { saveCouponAction } from "../actions/coupons-admin";
import {
  COUPON_NAME_MAX,
  EMPTY_COUPON_DRAFT,
  couponActions,
  couponIssues,
  draftOfCoupon,
  type CouponDraft,
  type CouponView,
} from "../coupon-admin-rules";
import { decimalSeparator, minorDigits } from "../money";
import { CouponDialogs, type CouponDialog } from "./coupon-dialogs";
import { CouponDiscountFields } from "./coupon-discount-fields";
import { CouponBadge, useUsageText } from "./coupon-parts";
import { FormSection } from "./form-section";
import { useFieldHelp } from "./use-field-help";

/**
 * The editor of a coupon, a full page. A new coupon takes everything; one that exists changes only its name, its limits,
 * its last day and the plans it applies to: what it takes off is fixed when it is made, so a change never rewrites the
 * discounts that already happened. A used coupon is archived, never deleted; the page says so before.
 */
export function CouponEditor({
  coupon,
  plans,
  permissions,
}: {
  /** `null`: a new coupon. */
  coupon: CouponView | null;
  plans: readonly { code: string; name: string }[];
  /** The permissions of the person that the editor needs (the actions ask again on the server). */
  permissions: readonly string[];
}) {
  const t = useTranslations("billing.platformCoupons.editor");
  const errors = useErrorText();
  const help = useFieldHelp("coupon");
  const locale = useLocale();
  const zone = useTimeZone() ?? "UTC";
  const router = useRouter();
  const usage = useUsageText();
  const creating = coupon === null;
  const typedIn = (currency: string) => ({
    decimal: decimalSeparator(locale),
    digits: minorDigits(currency),
    zone,
  });
  const [draft, setDraft] = useState<CouponDraft>(
    coupon === null ? EMPTY_COUPON_DRAFT : draftOfCoupon(coupon, typedIn(coupon.currency ?? "USD")),
  );
  const [issues, setIssues] = useState<readonly ApiIssue[]>([]);
  const [notice, setNotice] = useState<string | undefined>(undefined);
  const [dialog, setDialog] = useState<CouponDialog | null>(null);
  const [pending, startTransition] = useTransition();
  const has = (permission: string) => permissions.includes(permission);
  const actions = coupon === null ? null : couponActions(coupon, has);
  const readOnly = creating ? !has("coupon.create") : actions?.edit !== true;
  const fixed = !creating;
  const code = draft.currency.trim().toUpperCase();
  const typed = typedIn(/^[A-Z]{3}$/.test(code) ? code : "USD");
  const set = <K extends keyof CouponDraft>(key: K, value: CouponDraft[K]) => {
    setDraft({ ...draft, [key]: value });
  };
  const issueOf = (field: string) => issues.find((item) => item.field === field);
  const errorOf = (field: string, label: string) => {
    const found = issueOf(field);
    if (found === undefined) return undefined;
    // A day before today: said in words (the web and the backend send it without a range to show)
    if (field === "expires_at" && found.code === "out_of_range") return t("limits.expiresPast");
    return errors.issueText(found, label);
  };

  const save = () => {
    setNotice(undefined);
    const found = couponIssues(draft, creating, typed, new Date());
    setIssues(found);
    if (found.length > 0) return;
    startTransition(async () => {
      const result = await saveCouponAction(coupon?.id ?? null, draft, coupon?.prices ?? []);
      if (result.ok !== true) {
        const view = result.view ?? { kind: "unavailable" as const };
        setIssues(view.issues ?? []);
        if (view.reason === "coupon_code_taken") setIssues([{ field: "code", code: "duplicate" }]);
        setNotice(errors.text(view));
        return;
      }
      toast({ title: creating ? t("created") : t("saved"), tone: "success" });
      router.push("/platform/coupons");
      router.refresh();
    });
  };

  const toggle = (planCode: string, on: boolean) => {
    set("plans", on ? [...draft.plans, planCode] : draft.plans.filter((item) => item !== planCode));
  };

  return (
    <div className="flex max-w-3xl flex-col gap-5" data-testid="coupon-editor">
      {notice === undefined ? null : <InlineAlert tone="danger">{notice}</InlineAlert>}
      {coupon?.status === "archived" ? (
        <InlineAlert tone="info">{t("archivedBody")}</InlineAlert>
      ) : readOnly ? (
        <InlineAlert tone="info">{t("readOnly")}</InlineAlert>
      ) : null}
      {coupon !== null && coupon.redeemedCount > 0 ? (
        <InlineAlert tone="info">
          <p className="m-0" data-testid="coupon-used-note">
            {t("usedBody", { used: usage(coupon) })}
          </p>
        </InlineAlert>
      ) : null}
      {coupon === null ? null : (
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <CouponBadge coupon={coupon} />
          <span data-testid="coupon-usage">{usage(coupon)}</span>
        </div>
      )}
      <FormSection id="basics" title={t("basics.title")}>
        <Field
          label={t("basics.code")}
          {...help("code", t("basics.code"))}
          required={creating}
          hint={creating ? t("basics.codeHint") : t("basics.codeFixed")}
          error={errorOf("code", t("basics.code"))}
        >
          {(control) => (
            <Input
              {...control}
              name="code"
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              maxLength={50}
              value={draft.code}
              readOnly={fixed}
              disabled={fixed}
              invalid={issueOf("code") !== undefined}
              onChange={(event) => {
                set("code", event.target.value);
              }}
            />
          )}
        </Field>
        <Field
          label={t("basics.name")}
          {...help("name", t("basics.name"))}
          required
          error={errorOf("name", t("basics.name"))}
        >
          {(control) => (
            <Input
              {...control}
              name="name"
              autoComplete="off"
              maxLength={COUPON_NAME_MAX}
              value={draft.name}
              disabled={readOnly}
              invalid={issueOf("name") !== undefined}
              onChange={(event) => {
                set("name", event.target.value);
              }}
            />
          )}
        </Field>
      </FormSection>
      <FormSection
        id="discount"
        title={t("discount.title")}
        description={fixed ? t("discount.fixed") : t("discount.body")}
      >
        <CouponDiscountFields draft={draft} onChange={setDraft} issues={issues} fixed={fixed} />
      </FormSection>
      <FormSection id="limits" title={t("limits.title")} description={t("limits.body")}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label={t("limits.max")}
            {...help("max", t("limits.max"))}
            hint={t("limits.maxHint")}
            error={errorOf("max_redemptions", t("limits.max"))}
          >
            {(control) => (
              <Input
                {...control}
                inputMode="numeric"
                autoComplete="off"
                value={draft.maxRedemptions}
                disabled={readOnly}
                invalid={issueOf("max_redemptions") !== undefined}
                onChange={(event) => {
                  set("maxRedemptions", event.target.value);
                }}
              />
            )}
          </Field>
          <Field
            label={t("limits.perOwner")}
            {...help("perOwner", t("limits.perOwner"))}
            hint={t("limits.perOwnerHint")}
            error={errorOf("max_per_owner", t("limits.perOwner"))}
          >
            {(control) => (
              <Input
                {...control}
                inputMode="numeric"
                autoComplete="off"
                value={draft.maxPerOwner}
                disabled={readOnly}
                invalid={issueOf("max_per_owner") !== undefined}
                onChange={(event) => {
                  set("maxPerOwner", event.target.value);
                }}
              />
            )}
          </Field>
        </div>
        <Field
          label={t("limits.expires")}
          {...help("expires", t("limits.expires"))}
          hint={t("limits.expiresHint")}
          error={errorOf("expires_at", t("limits.expires"))}
        >
          {(control) => (
            <DatePicker
              {...control}
              value={draft.expiresDay}
              disabled={readOnly}
              invalid={issueOf("expires_at") !== undefined}
              onValueChange={(value) => {
                set("expiresDay", value);
              }}
            />
          )}
        </Field>
      </FormSection>
      <FormSection id="plans" title={t("plans.title")} description={t("plans.body")}>
        {plans.length === 0 ? (
          <p className="m-0 text-sm text-muted">{t("plans.none")}</p>
        ) : (
          plans.map((plan) => (
            <Checkbox
              key={plan.code}
              label={plan.name}
              checked={draft.plans.includes(plan.code)}
              disabled={readOnly}
              onChange={(event) => {
                toggle(plan.code, event.target.checked);
              }}
            />
          ))
        )}
        {coupon !== null && coupon.prices.length > 0 ? (
          <p className="m-0 text-[13px] text-muted">
            {t("plans.prices", { count: coupon.prices.length })}
          </p>
        ) : null}
      </FormSection>
      <div className="sticky bottom-3 z-20 flex flex-wrap justify-end gap-3 rounded-lg border border-border bg-surface p-3 shadow-card max-md:bottom-20">
        {coupon !== null && actions?.archive === true ? (
          <Button
            variant="secondary"
            className="me-auto"
            data-testid="coupon-archive"
            onClick={() => {
              setDialog({ kind: "archive", coupon });
            }}
          >
            {t("archive")}
          </Button>
        ) : null}
        {coupon !== null && actions?.remove === true ? (
          <Button
            variant="danger"
            data-testid="coupon-delete"
            onClick={() => {
              setDialog({ kind: "delete", coupon });
            }}
          >
            {t("delete")}
          </Button>
        ) : null}
        <Button asChild variant="secondary">
          <Link href="/platform/coupons">{t("cancel")}</Link>
        </Button>
        <Button
          variant="primary"
          loading={pending}
          disabled={readOnly}
          data-testid="coupon-save"
          onClick={save}
        >
          {creating ? t("create") : t("save")}
        </Button>
      </div>
      <CouponDialogs
        dialog={dialog}
        onClose={() => {
          setDialog(null);
        }}
        afterDone={() => {
          router.push("/platform/coupons");
        }}
      />
    </div>
  );
}
