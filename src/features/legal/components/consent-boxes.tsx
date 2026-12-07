"use client";

import { useTranslations } from "next-intl";
import { Checkbox } from "@/components/ui";
import { isLegalKind, type LegalKind, type LegalLink } from "../links";

/** The text key of a consent: the two the web knows by name (they have a page), any other type is written generically. */
export const consentTypeKey = (type: string): LegalKind | "other" =>
  isLegalKind(type) ? type : "other";

export interface ConsentBoxesProps {
  /** The consents to ask (`required_consents` of the backend, or `consents_missing`). */
  consents: readonly { type: string }[];
  links: Record<LegalKind, LegalLink>;
  /** Which are ticked, by type. */
  value: Readonly<Record<string, boolean>>;
  onChange: (type: string, accepted: boolean) => void;
  /** Mark the ones that are not ticked as a mistake (after the person tried to continue). */
  showErrors?: boolean;
  disabled?: boolean;
}

/**
 * One checkbox per consent, each with the link to the text it is about. The web asks; the backend decides (it refuses a
 * sign-up that lacks one, and the version sent is always the one the backend named, never one typed by the person).
 */
export function ConsentBoxes({
  consents,
  links,
  value,
  onChange,
  showErrors = false,
  disabled = false,
}: ConsentBoxesProps) {
  const t = useTranslations("legal.consents");
  return (
    <fieldset className="m-0 flex min-w-0 flex-col gap-1 border-0 p-0" data-testid="consents">
      <legend className="sr-only">{t("legend")}</legend>
      {consents.map(({ type }) => {
        const key = consentTypeKey(type);
        const missing = showErrors && value[type] !== true;
        const link = key === "other" ? null : links[key];
        const errorId = `consent-${type}-error`;
        return (
          <div key={type} className="flex flex-col">
            <Checkbox
              name={`consent_${type}`}
              checked={value[type] === true}
              disabled={disabled}
              aria-invalid={missing ? true : undefined}
              aria-describedby={missing ? errorId : undefined}
              onChange={(event) => {
                onChange(type, event.target.checked);
              }}
              label={
                link === null
                  ? t("accept.other", { type })
                  : t.rich(`accept.${key}`, {
                      link: (chunks) => (
                        <a
                          href={link.href}
                          className="underline underline-offset-4 hover:text-accent"
                          // Always a new tab: what the person already typed is not lost
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          {chunks}
                        </a>
                      ),
                    })
              }
            />
            {missing ? (
              <p id={errorId} role="alert" className="m-0 ps-8 text-[13px] font-medium text-danger">
                {t("required")}
              </p>
            ) : null}
          </div>
        );
      })}
    </fieldset>
  );
}
