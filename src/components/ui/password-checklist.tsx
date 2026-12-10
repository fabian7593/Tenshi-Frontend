"use client";

import { Check, Circle, Info } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { joinSentences } from "@/lib/i18n/format";
import {
  DEFAULT_PASSWORD_POLICY,
  liveRulesOf,
  policyChecks,
  type PasswordPolicy,
  type PolicyRuleCode,
} from "@/lib/validation";
import { cn } from "./cn";

/** The failed rules of a refusal of the backend as one sentence, to show next to the field of the password. */
export function useRuleMessages(): (
  rules: readonly PolicyRuleCode[] | undefined,
) => string | undefined {
  const t = useTranslations("ui.password.rule");
  const locale = useLocale();
  return (rules) =>
    rules === undefined
      ? undefined
      : joinSentences(
          rules.map((rule) => t(rule)),
          locale,
        );
}

/**
 * The rules of the password as a list that ticks itself while the person types (registration, reset and change). It
 * shows only the rules the policy of the backend turns on; the rules only the backend can judge (personal data, common
 * passwords) are listed as notes. Each change is announced politely (`aria-live`).
 */
export function PasswordChecklist({
  password,
  policy = DEFAULT_PASSWORD_POLICY,
  className,
}: {
  password: string;
  policy?: PasswordPolicy;
  className?: string;
}) {
  const t = useTranslations("ui.password");
  const checks = policyChecks(password, policy);
  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <p className="text-[13px] font-semibold text-muted">{t("title")}</p>
      <ul aria-live="polite" className="m-0 flex list-none flex-col gap-1.5 p-0">
        {liveRulesOf(policy).map((rule) => {
          const met = checks[rule];
          const Icon = met ? Check : Circle;
          return (
            <li
              key={rule}
              data-met={met}
              className={cn(
                "flex items-center gap-2 text-[13px]",
                met ? "text-success" : "text-muted",
              )}
            >
              <Icon className="size-4 shrink-0" aria-hidden="true" />
              <span>
                {rule === "length"
                  ? t("length", { min: policy.minLength, max: policy.maxLength })
                  : t(rule)}
              </span>
              <span className="sr-only">{met ? t("met") : t("unmet")}</span>
            </li>
          );
        })}
        {policy.blocksPersonalInfo ? (
          <li className="flex items-center gap-2 text-[13px] text-muted">
            <Info className="size-4 shrink-0" aria-hidden="true" />
            {t("notPersonal")}
          </li>
        ) : null}
        {policy.blocksCommonPasswords ? (
          <li className="flex items-center gap-2 text-[13px] text-muted">
            <Info className="size-4 shrink-0" aria-hidden="true" />
            {t("notCommon")}
          </li>
        ) : null}
      </ul>
    </div>
  );
}
