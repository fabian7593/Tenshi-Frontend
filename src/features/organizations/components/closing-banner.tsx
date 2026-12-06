"use client";

import { useFormatter, useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { Banner, Button } from "@/components/ui";
import { useErrorText } from "@/lib/api-error/use-error-text";
import type { CompanyState } from "../schemas";

/**
 * Warning at the top of every page of a company whose closing is scheduled: the last day and that the charges
 * stopped. For who may close it (`undo` is given) there is also a button that undoes it. With `hide` it has a close
 * button (X) that hides it for that closing date; in the last 7 days `hide` is not given and the X is not there.
 */
export function ClosingBanner({
  companyName,
  closesAt,
  undo,
  hide,
}: {
  companyName: string;
  closesAt: string;
  /** Given only to who holds `organization.close`. */
  undo?: () => Promise<CompanyState>;
  /** Given while the notice may still be hidden; remembers the choice on the server. */
  hide?: () => Promise<void>;
}) {
  const t = useTranslations("organizations.closing");
  const format = useFormatter();
  const errors = useErrorText();
  const [pending, startTransition] = useTransition();
  const [failure, setFailure] = useState<CompanyState["view"]>(undefined);
  const date = format.dateTime(new Date(closesAt), { dateStyle: "medium" });
  return (
    <div data-testid="closing-banner">
      <Banner
        tone="warning"
        {...(hide === undefined
          ? {}
          : {
              closeLabel: t("hide"),
              onClose: () => {
                startTransition(() => hide());
              },
            })}
      >
        <span className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <b>{t("on", { name: companyName, date })}</b>
          <span className="text-muted">{t("charges")}</span>
          {undo === undefined ? null : (
            <Button
              size="sm"
              variant="secondary"
              className="ms-auto"
              loading={pending}
              onClick={() => {
                startTransition(async () => {
                  const result = await undo();
                  setFailure(result.view);
                });
              }}
            >
              {t("undo")}
            </Button>
          )}
          {failure === undefined ? null : <span>{errors.text(failure)}</span>}
        </span>
      </Banner>
    </div>
  );
}
