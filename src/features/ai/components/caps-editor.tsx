"use client";

import { useState } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { Badge, Card, CardContent, CardHeader, CardTitle, Progress } from "@/components/ui";
import { capTone, usedShare, type CapsView } from "../rules";
import { CapField, useCapSaver } from "./cap-field";
import { Exceptions, type MemberOption } from "./exceptions";

const barTone = { ok: "accent", near: "warning", full: "danger" } as const;

/**
 * The three caps of the company (decision d13), in the order the backend applies them: the whole company, each role,
 * and the people with their own. Each row saves alone, and the screen shows what the backend answers.
 */
export function CapsEditor({
  initial,
  members,
}: {
  initial: CapsView;
  /** The members of the company, to give one an exception (empty without `organization.member_read`). */
  members: readonly MemberOption[];
}) {
  const t = useTranslations("ai.caps");
  const format = useFormatter();
  const [caps, setCaps] = useState(initial);
  const { save, pending } = useCapSaver(setCaps);
  const number = (value: number) => format.number(value);
  const wallet = caps.wallet ?? { limit: null, used: 0 };
  const share = usedShare(wallet.used, wallet.limit);
  const resets = format.dateTime(new Date(caps.resetsAt), { dateStyle: "long", timeZone: "UTC" });
  return (
    <div className="flex flex-col gap-4">
      <Card data-testid="ai-company-cap">
        <CardHeader>
          <CardTitle>{t("company.title")}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <p className="m-0 text-sm text-muted">{t("company.body")}</p>
          <div className="flex flex-col gap-1.5">
            <span className="text-sm font-semibold" data-testid="ai-company-used">
              {wallet.limit === null
                ? t("company.usedNoCap", { used: number(wallet.used) })
                : t("company.used", { used: number(wallet.used), limit: number(wallet.limit) })}
            </span>
            {share === null ? null : (
              <Progress
                label={t("company.title")}
                value={share * 100}
                tone={barTone[capTone(share)]}
              />
            )}
            <span className="text-[13px] text-muted">{t("company.resets", { date: resets })}</span>
          </div>
          <CapField
            key={`wallet-${String(wallet.limit)}`}
            testId="ai-company-cap-field"
            about="companyCap"
            label={t("company.field")}
            hint={t("company.hint")}
            value={wallet.limit}
            pending={pending}
            onSave={(monthlyCredits) => {
              save({ scope: "wallet", subject: null, monthlyCredits });
            }}
          />
        </CardContent>
      </Card>
      <Card data-testid="ai-role-caps">
        <CardHeader>
          <CardTitle>{t("roles.title")}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <p className="m-0 text-sm text-muted">{t("roles.body")}</p>
          {(caps.roles ?? []).length === 0 ? (
            <p className="m-0 text-sm text-muted">{t("roles.empty")}</p>
          ) : (
            (caps.roles ?? []).map((role) => (
              <div key={role.code} className="flex flex-col gap-1">
                {role.monthlyCredits === 0 ? (
                  <Badge tone="neutral" className="self-start">
                    {t("roles.noAi")}
                  </Badge>
                ) : null}
                <CapField
                  key={`${role.code}-${String(role.monthlyCredits)}`}
                  testId={`ai-role-cap-${role.code}`}
                  about="roleCap"
                  label={role.name}
                  hint={t("roles.hint")}
                  value={role.monthlyCredits}
                  pending={pending}
                  onSave={(monthlyCredits) => {
                    save({ scope: "role", subject: role.code, monthlyCredits });
                  }}
                />
              </div>
            ))
          )}
        </CardContent>
      </Card>
      <Exceptions caps={caps} members={members} pending={pending} save={save} />
    </div>
  );
}
