"use client";

import { Gift } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import Link from "@/components/ui/link";
import { useState } from "react";
import { Button, Card, CardContent, CardHeader, CardTitle, DescriptionList } from "@/components/ui";
import { lastDayOf, rowActions, type SubscriptionRow } from "../admin-rules";
import { stateOf } from "../subscription-rules";
import { AdminDialogs, type AdminDialog, type PlanChoice } from "./admin-dialogs";
import { ComplimentaryBadge } from "./complimentary-badge";
import { StateBadge } from "./state-badge";

/**
 * The card "Plan" of the page of a company: its plan and state, and the same actions as the list of subscriptions of the
 * platform (give a plan when it has none, change it, extend it, cancel it at the end or end it now). It only draws what
 * the page read and opens the shared dialogs; each action asks for its permission again on the server.
 */
export function CompanyPlanCard({
  company,
  row,
  plans,
  seatsOn,
  permissions,
}: {
  /** `coveredBy`: the agency that pays for this client space. */
  company: { id: string; name: string; coveredBy: string | null };
  /** `null`: the company has no subscription of its own: it is on the default plan, or its agency pays. */
  row: SubscriptionRow | null;
  plans: readonly PlanChoice[];
  /** The app counts the people of a company: a gift may say how many fit. */
  seatsOn: boolean;
  permissions: readonly string[];
}) {
  const t = useTranslations("billing.admin");
  const gift = useTranslations("billing.gift");
  const seats = useTranslations("billing.seats");
  const format = useFormatter();
  const [dialog, setDialog] = useState<AdminDialog | null>(null);
  const has = (permission: string) => permissions.includes(permission);
  const actions = row === null ? null : rowActions(row, has);
  const last = row === null ? null : lastDayOf(row);
  const open = (next: AdminDialog) => () => {
    setDialog(next);
  };

  return (
    <Card data-testid="company-plan-card">
      <CardHeader>
        <CardTitle>{t("companyCard.title")}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {row === null ? (
          <p className="m-0 text-sm text-muted">
            {company.coveredBy === null
              ? t("companyCard.none")
              : t("companyCard.covered", { agency: company.coveredBy })}
          </p>
        ) : (
          <DescriptionList
            items={[
              {
                label: t("companyCard.plan"),
                value: (
                  <span className="flex flex-wrap items-center gap-2">
                    {row.planName}
                    {row.complimentary ? <ComplimentaryBadge /> : null}
                  </span>
                ),
              },
              ...(row.quantity === null
                ? []
                : [{ label: seats("label"), value: format.number(row.quantity) }]),
              { label: t("companyCard.status"), value: <StateBadge state={stateOf(row)} /> },
              {
                label: row.complimentary ? gift("length") : t("companyCard.periodEnd"),
                value:
                  last === null
                    ? gift("noEnd")
                    : format.dateTime(new Date(last), { dateStyle: "long" }),
              },
            ]}
          />
        )}
        <div className="flex flex-wrap gap-2">
          {row === null && has("subscription.create") ? (
            <Button
              variant="primary"
              onClick={open({
                kind: "give",
                target: { kind: "company", id: company.id, label: company.name },
              })}
            >
              <Gift aria-hidden="true" />
              {t("give")}
            </Button>
          ) : null}
          {row !== null && actions?.changePlan === true ? (
            <Button variant="secondary" onClick={open({ kind: "change", row })}>
              {t("actions.changePlan")}
            </Button>
          ) : null}
          {row !== null && actions?.extend === true ? (
            <Button variant="secondary" onClick={open({ kind: "extend", row })}>
              {t("actions.extend")}
            </Button>
          ) : null}
          {row !== null && actions?.cancelAtEnd === true ? (
            <Button variant="secondary" onClick={open({ kind: "cancel", row })}>
              {t("actions.cancelAtEnd")}
            </Button>
          ) : null}
          {row !== null && actions?.endNow === true ? (
            <Button variant="danger" onClick={open({ kind: "end", row })}>
              {t("actions.endNow")}
            </Button>
          ) : null}
          <Button asChild variant="ghost">
            <Link href="/platform/subscriptions">{t("companyCard.manage")}</Link>
          </Button>
        </div>
      </CardContent>
      <AdminDialogs
        dialog={dialog}
        plans={plans}
        single={false}
        seatsOn={seatsOn}
        onClose={() => {
          setDialog(null);
        }}
      />
    </Card>
  );
}
